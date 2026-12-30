use std::{env, path::PathBuf};

use anyhow::{Context, bail};

const MIN_TOKEN_LENGTH: usize = 16;

pub struct Config {
    pub host: String,
    pub port: u16,
    pub token: String,
    pub ffmpeg_path: PathBuf,
    pub ffprobe_path: PathBuf,
    pub media_root: PathBuf,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let token = env::var("MEDIA_SERVICE_TOKEN").context("MEDIA_SERVICE_TOKEN must be set")?;
        if token.len() < MIN_TOKEN_LENGTH {
            bail!("MEDIA_SERVICE_TOKEN must have at least {MIN_TOKEN_LENGTH} characters");
        }

        Ok(Self {
            host: env::var("SERVER_HOST").unwrap_or_else(|_| "localhost".into()),
            port: port_from_env()?,
            token,
            ffmpeg_path: env::var_os("FFMPEG_PATH").map_or_else(|| "ffmpeg".into(), PathBuf::from),
            ffprobe_path: env::var_os("FFPROBE_PATH").map_or_else(|| "ffprobe".into(), PathBuf::from),
            media_root: env::var_os("MEDIA_ROOT").map(PathBuf::from).context("MEDIA_ROOT must be set")?,
        })
    }
}

pub fn port_from_env() -> anyhow::Result<u16> {
    env::var("MEDIA_PORT").context("MEDIA_PORT must be set")?.parse().context("MEDIA_PORT must be a port number")
}
