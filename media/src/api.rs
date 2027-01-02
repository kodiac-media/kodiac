use std::{io, path::PathBuf, sync::Arc};

use axum::{
    Json, Router,
    extract::{Query, Request, State},
    http::{StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
};
use futures_util::{StreamExt, stream};
use serde::{Deserialize, Serialize};
use subtle::ConstantTimeEq;
use tokio::sync::Semaphore;
use tower_http::trace::TraceLayer;
use utoipa::{
    IntoParams, Modify, OpenApi, ToSchema,
    openapi::security::{HttpAuthScheme, HttpBuilder, SecurityScheme},
};
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::{
    ffmpeg::{Ffmpeg, VideoEncoder},
    file_name::LibraryType,
    gpu::Gpu,
    library::{self, FileList},
    playback::{
        routes::{self, Playback},
        token::PlaybackClaims,
    },
    probe::{self, MediaInfo},
};

const MAX_FILES_PER_ANALYSIS: usize = 100;
/// More processes slow down hard disks, because they read from many places at once.
const MAX_PARALLEL_PROBES: usize = 4;

pub struct AppState {
    token: String,
    ffmpeg: Ffmpeg,
    gpus: Vec<Gpu>,
    ffprobe_path: PathBuf,
    media_root: PathBuf,
    probes: Semaphore,
}

impl AppState {
    pub fn new(token: String, ffmpeg: Ffmpeg, gpus: Vec<Gpu>, ffprobe_path: PathBuf, media_root: PathBuf) -> Self {
        Self { token, ffmpeg, gpus, ffprobe_path, media_root, probes: Semaphore::new(MAX_PARALLEL_PROBES) }
    }
}

#[derive(OpenApi)]
#[openapi(info(title = "Kodiac Media Service"), components(schemas(LibraryType, PlaybackClaims)), modifiers(&SecurityAddon))]
struct ApiDoc;

struct SecurityAddon;

impl Modify for SecurityAddon {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        let scheme = SecurityScheme::Http(HttpBuilder::new().scheme(HttpAuthScheme::Bearer).build());
        openapi.components.get_or_insert_default().add_security_scheme("serviceToken", scheme);
    }
}

/// Endpoints below `/internal` are only for the API. The reverse proxy must not expose them.
fn internal_routes() -> OpenApiRouter<Arc<AppState>> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .routes(routes!(status))
        .routes(routes!(list_folders))
        .routes(routes!(list_files))
        .routes(routes!(analyze_files))
}

pub fn openapi() -> utoipa::openapi::OpenApi {
    internal_routes().into_openapi()
}

pub fn router(state: Arc<AppState>, playback: Arc<Playback>) -> Router {
    let (internal, _) = internal_routes().split_for_parts();
    // The path contains the playback token, so it must not get into the log
    let playback_trace = TraceLayer::new_for_http().make_span_with(|_: &Request| tracing::debug_span!("playback request"));

    Router::new()
        .merge(internal.route_layer(middleware::from_fn_with_state(state.clone(), require_service_token)))
        .route("/healthcheck/live", get(|| async { "OK" }))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
        .merge(routes::router(playback).layer(playback_trace))
}

async fn require_service_token(State(state): State<Arc<AppState>>, request: Request, next: Next) -> Result<Response, StatusCode> {
    let token = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.as_bytes().strip_prefix(b"Bearer "))
        .ok_or(StatusCode::UNAUTHORIZED)?;

    if bool::from(token.ct_eq(state.token.as_bytes())) { Ok(next.run(request).await) } else { Err(StatusCode::UNAUTHORIZED) }
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
struct Status {
    version: String,
    ffmpeg_version: String,
    /// Encoders that work on this machine, ordered by preference
    video_encoders: Vec<VideoEncoder>,
    /// GPUs that can convert video
    gpus: Vec<Gpu>,
}

#[utoipa::path(
    get,
    path = "/internal/status",
    operation_id = "getStatus",
    responses((status = OK, body = Status), (status = UNAUTHORIZED)),
    security(("serviceToken" = []))
)]
async fn status(State(state): State<Arc<AppState>>) -> Json<Status> {
    Json(Status {
        version: env!("CARGO_PKG_VERSION").into(),
        ffmpeg_version: state.ffmpeg.version.clone(),
        video_encoders: state.ffmpeg.encoders.clone(),
        gpus: state.gpus.clone(),
    })
}

#[derive(Debug, Serialize, ToSchema)]
struct ErrorBody {
    message: String,
}

struct ApiError(StatusCode, String);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(ErrorBody { message: self.1 })).into_response()
    }
}

impl From<io::Error> for ApiError {
    fn from(error: io::Error) -> Self {
        let status = match error.kind() {
            io::ErrorKind::InvalidInput => StatusCode::BAD_REQUEST,
            io::ErrorKind::NotFound | io::ErrorKind::NotADirectory => StatusCode::NOT_FOUND,
            _ => StatusCode::INTERNAL_SERVER_ERROR,
        };
        Self(status, error.to_string())
    }
}

/// The file system can block for a long time, for example when a disk has to start.
async fn run_blocking<T: Send + 'static>(task: impl FnOnce() -> io::Result<T> + Send + 'static) -> Result<T, ApiError> {
    Ok(tokio::task::spawn_blocking(task).await.map_err(io::Error::other)??)
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
struct ListFoldersQuery {
    /// Relative to the media root. Empty for the media root itself.
    #[serde(default)]
    path: String,
}

#[utoipa::path(
    get,
    path = "/internal/folders",
    operation_id = "listFolders",
    params(ListFoldersQuery),
    responses(
        (status = OK, body = Vec<String>, description = "Names of the folders in the given folder"),
        (status = BAD_REQUEST, body = ErrorBody),
        (status = UNAUTHORIZED),
        (status = NOT_FOUND, body = ErrorBody),
    ),
    security(("serviceToken" = []))
)]
async fn list_folders(State(state): State<Arc<AppState>>, Query(query): Query<ListFoldersQuery>) -> Result<Json<Vec<String>>, ApiError> {
    run_blocking(move || library::list_folders(&state.media_root, &query.path)).await.map(Json)
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
struct ListFilesQuery {
    /// A folder of the library, relative to the media root
    folder: String,
    #[serde(rename = "type")]
    #[param(rename = "type")]
    library_type: LibraryType,
}

#[utoipa::path(
    get,
    path = "/internal/files",
    operation_id = "listFiles",
    params(ListFilesQuery),
    responses(
        (status = OK, body = FileList),
        (status = BAD_REQUEST, body = ErrorBody),
        (status = UNAUTHORIZED),
        (status = NOT_FOUND, body = ErrorBody),
    ),
    security(("serviceToken" = []))
)]
async fn list_files(State(state): State<Arc<AppState>>, Query(query): Query<ListFilesQuery>) -> Result<Json<FileList>, ApiError> {
    run_blocking(move || library::list_files(&state.media_root, &query.folder, query.library_type)).await.map(Json)
}

#[derive(Deserialize, ToSchema)]
struct AnalyzeFilesRequest {
    /// Relative to the media root
    #[schema(max_items = 100)]
    paths: Vec<String>,
}

#[derive(Serialize, ToSchema)]
struct AnalyzedFile {
    path: String,
    /// Missing if the file cannot be read
    info: Option<MediaInfo>,
}

#[utoipa::path(
    post,
    path = "/internal/analyze",
    operation_id = "analyzeFiles",
    request_body = AnalyzeFilesRequest,
    responses(
        (status = OK, body = Vec<AnalyzedFile>, description = "One entry per path, in the same order"),
        (status = BAD_REQUEST, body = ErrorBody),
        (status = UNAUTHORIZED),
    ),
    security(("serviceToken" = []))
)]
async fn analyze_files(
    State(state): State<Arc<AppState>>,
    Json(request): Json<AnalyzeFilesRequest>,
) -> Result<Json<Vec<AnalyzedFile>>, ApiError> {
    if request.paths.len() > MAX_FILES_PER_ANALYSIS {
        return Err(ApiError(StatusCode::BAD_REQUEST, format!("At most {MAX_FILES_PER_ANALYSIS} files can be analyzed at once")));
    }

    let files = stream::iter(request.paths)
        .map(|path| async {
            let info = analyze_file(&state, &path).await;
            if let Err(error) = &info {
                tracing::warn!(path, error = format!("{error:#}"), "Cannot analyze a file");
            }
            AnalyzedFile { path, info: info.ok() }
        })
        .buffered(MAX_PARALLEL_PROBES)
        .collect()
        .await;
    Ok(Json(files))
}

async fn analyze_file(state: &AppState, path: &str) -> anyhow::Result<MediaInfo> {
    let _permit = state.probes.acquire().await?;
    let file = library::resolve(&state.media_root, path)?;
    probe::probe(&state.ffprobe_path, &file).await
}

#[cfg(test)]
mod tests {
    use std::{fs, path::Path};

    use axum::{body::Body, http::Method};
    use http_body_util::BodyExt;
    use serde_json::{Value, json};
    use tempfile::tempdir;
    use tower::ServiceExt;

    use super::*;
    use crate::{
        ffmpeg::VideoCodec,
        gpu::{Device, Devices},
        playback::session::{Sessions, Settings},
    };

    const TOKEN: &str = "test-token-with-enough-characters";

    fn router_with_media(media_root: &Path) -> Router {
        let cache = tempdir().unwrap();
        let settings = Settings {
            ffmpeg_path: "ffmpeg".into(),
            ffprobe_path: "ffprobe".into(),
            cache_path: cache.path().into(),
            max_cache_size: 0,
            max_processes: 1,
            devices: Devices::new(Vec::new(), Device::Cpu),
        };
        let playback = Playback::new(TOKEN, media_root.into(), Sessions::new(settings).unwrap()).unwrap();
        let encoder = VideoEncoder { name: "h264_nvenc".into(), codec: VideoCodec::H264, hardware: true };
        let ffmpeg = Ffmpeg { version: "7.1".into(), encoders: vec![encoder] };
        let gpus = vec![Gpu { id: "GPU-1".into(), name: "NVIDIA GeForce RTX 3080".into() }];
        router(Arc::new(AppState::new(TOKEN.into(), ffmpeg, gpus, "ffprobe".into(), media_root.into())), Arc::new(playback))
    }

    fn test_router() -> Router {
        router_with_media(Path::new("/does/not/exist"))
    }

    async fn get_status(authorization: Option<&str>) -> Response {
        let mut request = Request::builder().uri("/internal/status");
        if let Some(authorization) = authorization {
            request = request.header(header::AUTHORIZATION, authorization);
        }
        test_router().oneshot(request.body(Body::empty()).unwrap()).await.unwrap()
    }

    async fn send(media_root: &Path, method: Method, uri: &str, body: Option<Value>) -> (StatusCode, Value) {
        let request = Request::builder()
            .method(method)
            .uri(uri)
            .header(header::AUTHORIZATION, format!("Bearer {TOKEN}"))
            .header(header::CONTENT_TYPE, "application/json")
            .body(body.map_or_else(Body::empty, |body| Body::from(body.to_string())))
            .unwrap();
        let response = router_with_media(media_root).oneshot(request).await.unwrap();
        let status = response.status();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        (status, serde_json::from_slice(&body).unwrap())
    }

    #[tokio::test]
    async fn lists_folders_and_files() {
        let root = tempdir().unwrap();
        fs::create_dir(root.path().join("movies")).unwrap();
        fs::write(root.path().join("movies/Heat (1995).mkv"), "video").unwrap();

        assert_eq!(send(root.path(), Method::GET, "/internal/folders", None).await, (StatusCode::OK, json!(["movies"])));

        let (status, list) = send(root.path(), Method::GET, "/internal/files?folder=movies&type=movies", None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(list["files"][0]["path"], "Heat (1995).mkv");
        assert_eq!(
            list["files"][0]["detected"],
            json!({ "type": "movie", "title": "Heat", "year": 1995, "alternativeTitle": null, "alternativeYear": null, "season": null, "episodes": [], "tmdbId": null, "edition": null })
        );
    }

    #[tokio::test]
    async fn reports_wrong_folders() {
        let root = tempdir().unwrap();

        let (status, body) = send(root.path(), Method::GET, "/internal/files?folder=missing&type=movies", None).await;
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert!(body["message"].is_string());
        assert_eq!(send(root.path(), Method::GET, "/internal/folders?path=..", None).await.0, StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn reports_files_that_cannot_be_analyzed() {
        let root = tempdir().unwrap();
        fs::write(root.path().join("broken.mkv"), "no video").unwrap();

        let body = json!({ "paths": ["broken.mkv", "/etc/passwd"] });
        let (status, files) = send(root.path(), Method::POST, "/internal/analyze", Some(body)).await;

        assert_eq!(status, StatusCode::OK);
        assert_eq!(files, json!([{ "path": "broken.mkv", "info": null }, { "path": "/etc/passwd", "info": null }]));
    }

    #[tokio::test]
    async fn returns_the_status() {
        let response = get_status(Some(&format!("Bearer {TOKEN}"))).await;

        assert_eq!(response.status(), StatusCode::OK);
        let body = response.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(
            serde_json::from_slice::<Value>(&body).unwrap(),
            json!({
                "version": env!("CARGO_PKG_VERSION"),
                "ffmpegVersion": "7.1",
                "videoEncoders": [{ "name": "h264_nvenc", "codec": "h264", "hardware": true }],
                "gpus": [{ "id": "GPU-1", "name": "NVIDIA GeForce RTX 3080" }],
            })
        );
    }

    #[tokio::test]
    async fn rejects_requests_without_the_service_token() {
        for authorization in [None, Some("Bearer wrong"), Some(TOKEN)] {
            assert_eq!(get_status(authorization).await.status(), StatusCode::UNAUTHORIZED);
        }
    }

    #[tokio::test]
    async fn healthcheck_needs_no_token() {
        let request = Request::builder().uri("/healthcheck/live").body(Body::empty()).unwrap();

        assert_eq!(test_router().oneshot(request).await.unwrap().status(), StatusCode::OK);
    }
}
