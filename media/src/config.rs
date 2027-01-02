use std::{env, path::PathBuf, str::FromStr};

use anyhow::{Context, anyhow, bail};

const MIN_TOKEN_LENGTH: usize = 16;
const DEFAULT_CACHE_MAX_GB: u64 = 10;
const DEFAULT_MAX_STREAMS: usize = 8;
const DEFAULT_MAX_CONVERSIONS: usize = 2;

pub struct Config {
    pub host: String,
    pub port: u16,
    pub token: String,
    pub ffmpeg_path: PathBuf,
    pub ffprobe_path: PathBuf,
    pub media_root: PathBuf,
    pub cache_path: PathBuf,
    /// In bytes
    pub max_cache_size: u64,
    /// Number of ffmpeg processes for playback
    pub max_streams: usize,
    /// Number of these processes that convert video
    pub max_conversions: usize,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let token = env::var("MEDIA_SERVICE_TOKEN").context("MEDIA_SERVICE_TOKEN must be set")?;
        if token.len() < MIN_TOKEN_LENGTH {
            bail!("MEDIA_SERVICE_TOKEN must have at least {MIN_TOKEN_LENGTH} characters");
        }

        let max_streams = number_from_env("MEDIA_MAX_STREAMS", DEFAULT_MAX_STREAMS)?;
        if max_streams == 0 {
            bail!("MEDIA_MAX_STREAMS must be at least 1");
        }

        let max_conversions = number_from_env("MEDIA_MAX_CONVERSIONS", DEFAULT_MAX_CONVERSIONS)?;
        if max_conversions == 0 {
            bail!("MEDIA_MAX_CONVERSIONS must be at least 1");
        }

        Ok(Self {
            host: env::var("SERVER_HOST").unwrap_or_else(|_| "localhost".into()),
            port: port_from_env()?,
            token,
            ffmpeg_path: env::var_os("FFMPEG_PATH").map_or_else(|| "ffmpeg".into(), PathBuf::from),
            ffprobe_path: env::var_os("FFPROBE_PATH").map_or_else(|| "ffprobe".into(), PathBuf::from),
            media_root: env::var_os("MEDIA_ROOT").map(PathBuf::from).context("MEDIA_ROOT must be set")?,
            cache_path: env::var_os("MEDIA_CACHE_PATH").map_or_else(env::temp_dir, PathBuf::from),
            max_cache_size: number_from_env("MEDIA_CACHE_MAX_GB", DEFAULT_CACHE_MAX_GB)?.saturating_mul(1_000_000_000),
            max_streams,
            max_conversions,
        })
    }
}

fn number_from_env<T: FromStr>(name: &str, default: T) -> anyhow::Result<T> {
    match env::var(name) {
        Ok(value) => value.parse().map_err(|_| anyhow!("{name} must be a whole number")),
        Err(_) => Ok(default),
    }
}

pub fn port_from_env() -> anyhow::Result<u16> {
    env::var("MEDIA_PORT").context("MEDIA_PORT must be set")?.parse().context("MEDIA_PORT must be a port number")
}
