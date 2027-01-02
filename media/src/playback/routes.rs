//! Public endpoints. The path contains the token, because players cannot send headers with it.

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, Mutex, PoisonError},
};

use axum::{
    Json, Router,
    body::Body,
    extract::{Path, Query, Request, State},
    http::{HeaderName, HeaderValue, Method, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use futures_util::TryStreamExt;
use serde::Deserialize;
use tokio::{fs::File, sync::Semaphore};
use tokio_util::io::ReaderStream;
use tower::ServiceExt;
use tower_http::{cors::CorsLayer, services::ServeFile, set_header::SetResponseHeaderLayer};

use crate::{
    library,
    playback::{
        session::{Session, SessionError, Sessions},
        subtitles,
        token::{self, HlsSelection, PlaybackClaims, TokenKey},
    },
};

const FILE_BUFFER_SIZE: usize = 256 * 1024;
/// Only the browser may keep video data, but no proxy.
const CACHE_PRIVATE: HeaderValue = HeaderValue::from_static("private, max-age=3600");
/// Clients load subtitles in parts, so that only a small part of the file is read.
const MAX_SUBTITLE_DURATION_MS: u64 = 10 * 60 * 1000;
/// More slow down the video on hard disks.
const MAX_PARALLEL_SUBTITLES: usize = 4;
const NO_STORE: HeaderValue = HeaderValue::from_static("no-store");

pub struct Playback {
    key: TokenKey,
    media_root: PathBuf,
    pub sessions: Arc<Sessions>,
    renewals: Renewals,
    subtitles: Semaphore,
}

impl Playback {
    pub fn new(service_token: &str, media_root: PathBuf, sessions: Arc<Sessions>) -> anyhow::Result<Self> {
        Ok(Self {
            key: TokenKey::derive(service_token)?,
            media_root,
            sessions,
            renewals: Renewals::default(),
            subtitles: Semaphore::new(MAX_PARALLEL_SUBTITLES),
        })
    }

    /// Checks the token and returns the file it belongs to.
    async fn authorize(&self, token: &str) -> Result<(PlaybackClaims, PathBuf), PlaybackError> {
        let claims = self.key.open(token).ok_or(PlaybackError::Unauthorized)?;
        if !self.renewals.is_valid(&claims, token::now()) {
            return Err(PlaybackError::Unauthorized);
        }
        let (root, path) = (self.media_root.clone(), claims.path.clone());
        let file = tokio::task::spawn_blocking(move || library::resolve(&root, path)).await.map_err(anyhow::Error::from)?;
        let file = file.ok().filter(|file| file.is_file()).ok_or(PlaybackError::NotFound)?;
        Ok((claims, file))
    }

    async fn session(&self, token: &str) -> Result<Arc<Session>, PlaybackError> {
        let (claims, file) = self.authorize(token).await?;
        let selection = claims.hls.ok_or(PlaybackError::NotFound)?;
        Ok(self.sessions.get_or_create(&claims.session, file, selection).await?)
    }
}

/// A player keeps the URL with its first token. A newer token of the same session extends the validity of the older ones.
/// The entries get lost with a restart, then the player has to ask the API for a new URL.
#[derive(Default)]
struct Renewals(Mutex<HashMap<String, Renewal>>);

struct Renewal {
    path: String,
    hls: Option<HlsSelection>,
    expires_at: u64,
    is_stopped: bool,
}

impl Renewals {
    fn is_valid(&self, claims: &PlaybackClaims, now: u64) -> bool {
        let renewals = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        match renewals.get(&claims.session) {
            Some(renewal) if renewal.is_stopped => false,
            Some(renewal) if renewal.path == claims.path && renewal.hls == claims.hls => claims.expires_at.max(renewal.expires_at) > now,
            _ => claims.expires_at > now,
        }
    }

    fn insert(&self, PlaybackClaims { session, path, hls, expires_at }: PlaybackClaims, now: u64, is_stopped: bool) {
        let mut renewals = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        renewals.retain(|_, renewal| renewal.expires_at > now);
        let expires_at = renewals.get(&session).map_or(expires_at, |renewal| renewal.expires_at.max(expires_at));
        renewals.insert(session, Renewal { path, hls, expires_at, is_stopped });
    }
}

#[derive(Debug)]
enum PlaybackError {
    Unauthorized,
    NotFound,
    Session(SessionError),
    Internal(anyhow::Error),
}

impl From<SessionError> for PlaybackError {
    fn from(error: SessionError) -> Self {
        Self::Session(error)
    }
}

impl From<anyhow::Error> for PlaybackError {
    fn from(error: anyhow::Error) -> Self {
        Self::Internal(error)
    }
}

impl IntoResponse for PlaybackError {
    fn into_response(self) -> Response {
        let status = match self {
            // Clients start the playback again after this status
            Self::Unauthorized | Self::Session(SessionError::Outdated) => StatusCode::UNAUTHORIZED,
            Self::NotFound | Self::Session(SessionError::NotFound) => StatusCode::NOT_FOUND,
            Self::Session(SessionError::Busy) => {
                return (StatusCode::SERVICE_UNAVAILABLE, [(header::RETRY_AFTER, "1"), (header::CACHE_CONTROL, "no-store")])
                    .into_response();
            }
            Self::Session(SessionError::Failed(error)) | Self::Internal(error) => {
                tracing::error!(error = format!("{error:#}"), "Cannot deliver a file");
                StatusCode::INTERNAL_SERVER_ERROR
            }
        };
        (status, [(header::CACHE_CONTROL, NO_STORE)]).into_response()
    }
}

pub fn router(playback: Arc<Playback>) -> Router {
    // The token is in the path and cookies are not used, so any origin may use the endpoints
    let cors = CorsLayer::new()
        .allow_origin(tower_http::cors::Any)
        .allow_methods([Method::GET, Method::HEAD, Method::POST])
        .allow_headers([header::RANGE]);
    // Tells nginx not to buffer
    let no_buffering = SetResponseHeaderLayer::overriding(HeaderName::from_static("x-accel-buffering"), HeaderValue::from_static("no"));

    Router::new()
        .route("/media/{token}/file", get(file))
        .route("/media/{token}/index.m3u8", get(playlist))
        .route("/media/{token}/init.mp4", get(init))
        .route("/media/{token}/subtitles/{index}", get(subtitles))
        .route("/media/{token}/{segment}", get(segment))
        .route("/media/{token}/statistics", get(statistics))
        .route("/media/{token}/renew", post(renew))
        .route("/media/{token}/stop", post(stop))
        .layer(no_buffering)
        .layer(cors)
        .with_state(playback)
}

async fn file(State(playback): State<Arc<Playback>>, Path(token): Path<String>, request: Request) -> Result<Response, PlaybackError> {
    let (claims, file) = playback.authorize(&token).await?;
    if claims.hls.is_some() {
        return Err(PlaybackError::NotFound);
    }
    let service = ServeFile::new(file).with_buf_chunk_size(FILE_BUFFER_SIZE);
    let mut response = service.oneshot(request).await.map_err(anyhow::Error::from)?.map(Body::new);
    let cache_control = if response.status().is_success() { CACHE_PRIVATE } else { NO_STORE };
    response.headers_mut().insert(header::CACHE_CONTROL, cache_control);
    Ok(response)
}

#[derive(Deserialize)]
struct PlaylistQuery {
    /// Position in seconds at which the client starts
    start: Option<f64>,
}

async fn playlist(
    State(playback): State<Arc<Playback>>,
    Path(token): Path<String>,
    Query(query): Query<PlaylistQuery>,
) -> Result<Response, PlaybackError> {
    let session = playback.session(&token).await?;
    let start = query.start.filter(|start| start.is_finite() && *start > 0.0);
    playback.sessions.prepare(&session, start.unwrap_or(0.0)).await?;
    let headers = [(header::CONTENT_TYPE, HeaderValue::from_static("application/vnd.apple.mpegurl")), (header::CACHE_CONTROL, NO_STORE)];
    Ok((headers, session.plan().playlist(start)).into_response())
}

async fn init(State(playback): State<Arc<Playback>>, Path(token): Path<String>) -> Result<Response, PlaybackError> {
    let session = playback.session(&token).await?;
    let file = playback.sessions.init(&session).await?;
    stream(session, file).await
}

async fn segment(State(playback): State<Arc<Playback>>, Path((token, name)): Path<(String, String)>) -> Result<Response, PlaybackError> {
    let segment = name.strip_suffix(".m4s").and_then(|segment| segment.parse().ok()).ok_or(PlaybackError::NotFound)?;
    let session = playback.session(&token).await?;
    let file = playback.sessions.segment(&session, segment).await?;
    stream(session, file).await
}

/// Technical details that the player can show. Not available for unchanged files.
async fn statistics(State(playback): State<Arc<Playback>>, Path(token): Path<String>) -> Result<Response, PlaybackError> {
    let (claims, _) = playback.authorize(&token).await?;
    let statistics = playback.sessions.statistics(&claims.session).await.ok_or(PlaybackError::NotFound)?;
    Ok(([(header::CACHE_CONTROL, NO_STORE)], Json(statistics)).into_response())
}

async fn stream(session: Arc<Session>, file: File) -> Result<Response, PlaybackError> {
    let size = file.metadata().await.map_err(anyhow::Error::from)?.len();
    let headers = [
        (header::CONTENT_TYPE, HeaderValue::from_static("video/mp4")),
        (header::CONTENT_LENGTH, size.into()),
        (header::CACHE_CONTROL, CACHE_PRIVATE),
    ];
    let chunks = ReaderStream::with_capacity(file, FILE_BUFFER_SIZE).inspect_ok(move |chunk| session.add_sent_bytes(chunk.len()));
    Ok((headers, Body::from_stream(chunks)).into_response())
}

#[derive(Deserialize)]
struct SubtitlesQuery {
    /// In milliseconds, like `to`
    from: u64,
    to: u64,
}

/// Returns the subtitles of one part of the video as `WebVTT`. `index` is the index of the stream in the file.
async fn subtitles(
    State(playback): State<Arc<Playback>>,
    Path((token, index)): Path<(String, u32)>,
    Query(SubtitlesQuery { from, to }): Query<SubtitlesQuery>,
) -> Result<Response, PlaybackError> {
    let (_, file) = playback.authorize(&token).await?;
    if to.checked_sub(from).is_none_or(|duration| duration > MAX_SUBTITLE_DURATION_MS) {
        return Err(PlaybackError::NotFound);
    }
    let _permit = playback.subtitles.acquire().await.map_err(anyhow::Error::from)?;
    let subtitles = subtitles::read(playback.sessions.ffmpeg_path(), &file, index, from, to).await?;
    let headers = [(header::CONTENT_TYPE, HeaderValue::from_static("text/vtt; charset=utf-8")), (header::CACHE_CONTROL, CACHE_PRIVATE)];
    Ok((headers, subtitles).into_response())
}

/// Accepts older tokens of the same session as long as this one is valid.
async fn renew(State(playback): State<Arc<Playback>>, Path(token): Path<String>) -> Result<StatusCode, PlaybackError> {
    let (claims, _) = playback.authorize(&token).await?;
    playback.renewals.insert(claims, token::now(), false);
    Ok(StatusCode::NO_CONTENT)
}

/// Ends a session when the client closes the player. Its tokens don't work anymore.
async fn stop(State(playback): State<Arc<Playback>>, Path(token): Path<String>) -> Result<StatusCode, PlaybackError> {
    // Works with expired tokens as well, because it only frees resources
    let claims = playback.key.open(&token).ok_or(PlaybackError::Unauthorized)?;
    let session = claims.session.clone();
    playback.renewals.insert(claims, token::now(), true);
    playback.sessions.stop(&session).await;
    Ok(StatusCode::NO_CONTENT)
}
