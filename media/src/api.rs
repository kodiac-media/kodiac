use std::sync::Arc;

use axum::{
    Json, Router,
    extract::{Request, State},
    http::{StatusCode, header},
    middleware::{self, Next},
    response::Response,
    routing::get,
};
use serde::Serialize;
use subtle::ConstantTimeEq;
use tower_http::trace::TraceLayer;
use utoipa::{
    Modify, OpenApi, ToSchema,
    openapi::security::{HttpAuthScheme, HttpBuilder, SecurityScheme},
};
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::ffmpeg::{Ffmpeg, VideoEncoder};

pub struct AppState {
    pub token: String,
    pub ffmpeg: Ffmpeg,
}

#[derive(OpenApi)]
#[openapi(info(title = "Kodiac Media Service"), modifiers(&SecurityAddon))]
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
    OpenApiRouter::with_openapi(ApiDoc::openapi()).routes(routes!(status))
}

pub fn openapi() -> utoipa::openapi::OpenApi {
    internal_routes().into_openapi()
}

pub fn router(state: Arc<AppState>) -> Router {
    let (internal, _) = internal_routes().split_for_parts();

    Router::new()
        .merge(internal.route_layer(middleware::from_fn_with_state(state.clone(), require_service_token)))
        .route("/healthcheck/live", get(|| async { "OK" }))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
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
    })
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use http_body_util::BodyExt;
    use serde_json::{Value, json};
    use tower::ServiceExt;

    use super::*;
    use crate::ffmpeg::VideoCodec;

    const TOKEN: &str = "test-token-with-enough-characters";

    fn test_router() -> Router {
        let encoder = VideoEncoder { name: "h264_nvenc".into(), codec: VideoCodec::H264, hardware: true };
        let ffmpeg = Ffmpeg { version: "7.1".into(), encoders: vec![encoder] };
        router(Arc::new(AppState { token: TOKEN.into(), ffmpeg }))
    }

    async fn get_status(authorization: Option<&str>) -> Response {
        let mut request = Request::builder().uri("/internal/status");
        if let Some(authorization) = authorization {
            request = request.header(header::AUTHORIZATION, authorization);
        }
        test_router().oneshot(request.body(Body::empty()).unwrap()).await.unwrap()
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
