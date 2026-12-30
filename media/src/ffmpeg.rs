use std::{path::Path, process::Stdio, time::Duration};

use anyhow::{Context, bail};
use serde::Serialize;
use tokio::{process::Command, time::timeout};
use utoipa::ToSchema;

const COMMAND_TIMEOUT: Duration = Duration::from_secs(15);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum VideoCodec {
    H264,
    Hevc,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VideoEncoder {
    /// Name of the encoder in ffmpeg
    pub name: String,
    pub codec: VideoCodec,
    pub hardware: bool,
}

#[derive(Clone, Debug)]
pub struct Ffmpeg {
    pub version: String,
    pub encoders: Vec<VideoEncoder>,
}

/// Ordered by preference
const CANDIDATES: [(&str, VideoCodec, bool); 4] = [
    ("h264_nvenc", VideoCodec::H264, true),
    ("hevc_nvenc", VideoCodec::Hevc, true),
    ("libx264", VideoCodec::H264, false),
    ("libx265", VideoCodec::Hevc, false),
];

pub async fn detect(ffmpeg_path: &Path) -> anyhow::Result<Ffmpeg> {
    let version = version(ffmpeg_path).await?;

    let mut encoders = Vec::new();
    for (name, codec, hardware) in CANDIDATES {
        if can_encode(ffmpeg_path, name).await {
            encoders.push(VideoEncoder { name: name.into(), codec, hardware });
        }
    }

    Ok(Ffmpeg { version, encoders })
}

async fn version(ffmpeg_path: &Path) -> anyhow::Result<String> {
    let output = timeout(COMMAND_TIMEOUT, Command::new(ffmpeg_path).arg("-version").kill_on_drop(true).output())
        .await
        .context("`ffmpeg -version` timed out")?
        .with_context(|| format!("Cannot run {}", ffmpeg_path.display()))?;
    if !output.status.success() {
        bail!("`ffmpeg -version` failed with {}", output.status);
    }
    parse_version(&String::from_utf8_lossy(&output.stdout)).context("Cannot read the ffmpeg version")
}

fn parse_version(output: &str) -> Option<String> {
    output.strip_prefix("ffmpeg version ")?.split_whitespace().next().map(Into::into)
}

/// Encodes a few frames, because `ffmpeg -encoders` also lists hardware encoders when there is no matching GPU or driver.
async fn can_encode(ffmpeg_path: &Path, encoder: &str) -> bool {
    let status = Command::new(ffmpeg_path)
        .args(["-hide_banner", "-loglevel", "error", "-nostdin"])
        .args(["-f", "lavfi", "-i", "color=size=256x256:rate=25", "-frames:v", "5"])
        .args(["-pix_fmt", "yuv420p", "-c:v", encoder, "-f", "null", "-"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .status();

    matches!(timeout(COMMAND_TIMEOUT, status).await, Ok(Ok(status)) if status.success())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_version() {
        assert_eq!(parse_version("ffmpeg version 7.1.1-Jellyfin Copyright (c) 2000-2025"), Some("7.1.1-Jellyfin".into()));
        assert_eq!(parse_version("something else"), None);
    }

    #[tokio::test]
    async fn detects_a_software_encoder() {
        let ffmpeg = detect(Path::new("ffmpeg")).await.unwrap();

        assert!(ffmpeg.encoders.iter().any(|encoder| encoder.codec == VideoCodec::H264 && !encoder.hardware));
    }

    #[tokio::test]
    async fn rejects_an_unknown_encoder() {
        assert!(!can_encode(Path::new("ffmpeg"), "does_not_exist").await);
    }

    #[tokio::test]
    async fn fails_without_ffmpeg() {
        assert!(detect(Path::new("/does/not/exist")).await.is_err());
    }
}
