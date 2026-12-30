mod api;
mod config;
mod ffmpeg;
mod file_name;
mod library;
mod probe;

use std::sync::Arc;

use anyhow::{Context, bail};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
};
use tracing_subscriber::EnvFilter;

use crate::{api::AppState, config::Config};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    match std::env::args().nth(1).as_deref() {
        None => serve().await,
        Some("openapi") => {
            println!("{}", api::openapi().to_pretty_json()?);
            Ok(())
        }
        Some("healthcheck") => healthcheck().await,
        Some(command) => bail!("Unknown command `{command}`"),
    }
}

async fn serve() -> anyhow::Result<()> {
    tracing_subscriber::fmt().with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"))).init();

    let config = Config::from_env()?;
    let ffmpeg = ffmpeg::detect(&config.ffmpeg_path).await?;
    tracing::info!(version = ffmpeg.version, encoders = ?ffmpeg.encoders, "Detected ffmpeg");

    if !config.media_root.is_dir() {
        tracing::warn!(path = %config.media_root.display(), "MEDIA_ROOT is not a folder");
    }

    let listener = TcpListener::bind((config.host.as_str(), config.port))
        .await
        .with_context(|| format!("Cannot listen on {}:{}", config.host, config.port))?;
    tracing::info!(address = %listener.local_addr()?, "Listening");

    let state = Arc::new(AppState::new(config.token, ffmpeg, config.ffprobe_path, config.media_root));
    axum::serve(listener, api::router(state)).with_graceful_shutdown(shutdown_signal()).await?;
    Ok(())
}

/// Used as container healthcheck, because the image contains no HTTP client.
async fn healthcheck() -> anyhow::Result<()> {
    let port = config::port_from_env()?;
    let mut stream = TcpStream::connect(("127.0.0.1", port)).await?;
    stream.write_all(b"GET /healthcheck/live HTTP/1.0\r\n\r\n").await?;

    let mut status_line = [0; 12];
    stream.read_exact(&mut status_line).await?;
    if !status_line.ends_with(b" 200") {
        bail!("Unexpected response: {}", String::from_utf8_lossy(&status_line));
    }
    Ok(())
}

async fn shutdown_signal() {
    let interrupt = tokio::signal::ctrl_c();

    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};

        match signal(SignalKind::terminate()) {
            Ok(mut terminate) => {
                tokio::select! {
                    _ = interrupt => {},
                    _ = terminate.recv() => {},
                }
            }
            Err(error) => {
                tracing::error!(%error, "Cannot listen for SIGTERM");
                interrupt.await.ok();
            }
        }
    }

    #[cfg(not(unix))]
    interrupt.await.ok();
}
