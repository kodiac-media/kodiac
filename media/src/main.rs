mod api;
mod config;
mod ffmpeg;
mod file_name;
mod library;
mod playback;
mod probe;

use std::{sync::Arc, time::Duration};

use anyhow::{Context, bail};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
};
use tracing_subscriber::EnvFilter;

use crate::{
    api::AppState,
    config::Config,
    playback::{
        convert::Encoder,
        routes::Playback,
        session::{Sessions, Settings},
    },
};

const DEFAULT_CPU_CONVERSIONS: usize = 2;
/// Drivers of GPUs for consumers allow more, but other programs use them as well.
const DEFAULT_GPU_CONVERSIONS: usize = 4;
/// Running video downloads would delay the exit for a long time.
const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(3);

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
    let encoder = Encoder::detect(&config.ffmpeg_path).await;
    tracing::info!(?encoder, "Selected the encoder for playback");

    if !config.media_root.is_dir() {
        tracing::warn!(path = %config.media_root.display(), "MEDIA_ROOT is not a folder");
    }

    let sessions = Sessions::new(Settings {
        ffmpeg_path: config.ffmpeg_path,
        ffprobe_path: config.ffprobe_path.clone(),
        cache_path: config.cache_path,
        max_cache_size: config.max_cache_size,
        max_processes: config.max_streams,
        max_conversions: config.max_conversions.unwrap_or(match encoder {
            Encoder::Cpu => DEFAULT_CPU_CONVERSIONS,
            Encoder::Nvidia => DEFAULT_GPU_CONVERSIONS,
        }),
        encoder,
    })?;
    tokio::spawn(sessions.clone().clean_up_regularly());
    let playback = Arc::new(Playback::new(&config.token, config.media_root.clone(), sessions.clone())?);

    let listener = TcpListener::bind((config.host.as_str(), config.port))
        .await
        .with_context(|| format!("Cannot listen on {}:{}", config.host, config.port))?;
    tracing::info!(address = %listener.local_addr()?, "Listening");

    let state = Arc::new(AppState::new(config.token, ffmpeg, config.ffprobe_path, config.media_root));
    let (shutdown, wait_for_shutdown) = tokio::sync::oneshot::channel::<()>();
    let server = axum::serve(listener, api::router(state, playback)).with_graceful_shutdown(async { drop(wait_for_shutdown.await) });
    let stop = async {
        shutdown_signal().await;
        shutdown.send(()).ok();
        sessions.stop_all().await;
        tokio::time::sleep(SHUTDOWN_TIMEOUT).await;
    };
    tokio::select! {
        result = server.into_future() => result?,
        () = stop => {}
    }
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
