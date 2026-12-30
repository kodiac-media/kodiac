//! Reads container, duration and streams of a video file with ffprobe.

use std::{collections::HashMap, path::Path, process::Stdio, time::Duration};

use anyhow::{Context, bail};
use serde::{Deserialize, Serialize};
use tokio::{process::Command, time::timeout};
use utoipa::ToSchema;

const PROBE_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Debug, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    /// Format names of ffprobe, for example `matroska,webm`
    pub container: String,
    pub duration_ms: u64,
    pub bit_rate: Option<u64>,
    pub video_streams: Vec<VideoStream>,
    pub audio_streams: Vec<AudioStream>,
    pub subtitle_streams: Vec<SubtitleStream>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum DynamicRange {
    Sdr,
    Hdr10,
    Hlg,
    DolbyVision,
}

#[derive(Debug, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VideoStream {
    /// Index of the stream in the file
    pub index: u32,
    pub codec: String,
    pub profile: Option<String>,
    pub level: Option<i32>,
    pub width: u32,
    pub height: u32,
    pub bit_depth: u8,
    pub frame_rate: Option<f64>,
    pub dynamic_range: DynamicRange,
    pub dolby_vision_profile: Option<u8>,
}

#[derive(Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AudioStream {
    /// Index of the stream in the file
    pub index: u32,
    pub codec: String,
    pub profile: Option<String>,
    pub channels: u32,
    /// Language code from the file, usually ISO 639-2
    pub language: Option<String>,
    pub title: Option<String>,
    pub is_default: bool,
}

#[derive(Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SubtitleStream {
    /// Index of the stream in the file
    pub index: u32,
    pub codec: String,
    /// Language code from the file, usually ISO 639-2
    pub language: Option<String>,
    pub title: Option<String>,
    pub is_default: bool,
    pub is_forced: bool,
}

#[derive(Deserialize)]
struct ProbeOutput {
    format: ProbeFormat,
    #[serde(default)]
    streams: Vec<ProbeStream>,
}

#[derive(Deserialize)]
struct ProbeFormat {
    format_name: String,
    duration: Option<String>,
    bit_rate: Option<String>,
}

#[derive(Deserialize)]
struct ProbeStream {
    index: u32,
    codec_type: Option<String>,
    codec_name: Option<String>,
    profile: Option<String>,
    level: Option<i32>,
    width: Option<u32>,
    height: Option<u32>,
    pix_fmt: Option<String>,
    avg_frame_rate: Option<String>,
    color_transfer: Option<String>,
    channels: Option<u32>,
    #[serde(default)]
    disposition: HashMap<String, u8>,
    #[serde(default)]
    tags: HashMap<String, String>,
    #[serde(default)]
    side_data_list: Vec<SideData>,
}

#[derive(Deserialize)]
struct SideData {
    dv_profile: Option<u8>,
}

pub async fn probe(ffprobe_path: &Path, file: &Path) -> anyhow::Result<MediaInfo> {
    let output = Command::new(ffprobe_path)
        .args(["-v", "error", "-protocol_whitelist", "file", "-print_format", "json", "-show_format", "-show_streams", "-i"])
        .arg(file)
        .stdin(Stdio::null())
        .kill_on_drop(true)
        .output();
    let output = timeout(PROBE_TIMEOUT, output).await.context("ffprobe timed out")?.context("Cannot run ffprobe")?;
    if !output.status.success() {
        bail!("ffprobe cannot read the file");
    }
    parse(&output.stdout)
}

fn parse(output: &[u8]) -> anyhow::Result<MediaInfo> {
    let ProbeOutput { format, streams } = serde_json::from_slice(output).context("Unexpected output of ffprobe")?;

    let mut info = MediaInfo {
        container: format.format_name,
        duration_ms: format.duration.as_deref().and_then(parse_duration_ms).unwrap_or(0),
        bit_rate: format.bit_rate.and_then(|bit_rate| bit_rate.parse().ok()),
        video_streams: Vec::new(),
        audio_streams: Vec::new(),
        subtitle_streams: Vec::new(),
    };
    for stream in streams {
        match stream.codec_type.as_deref() {
            // Embedded cover images are video streams as well
            Some("video") if !stream.has_disposition("attached_pic") => info.video_streams.push(stream.into_video()),
            Some("audio") => info.audio_streams.push(stream.into_audio()),
            Some("subtitle") => info.subtitle_streams.push(stream.into_subtitle()),
            _ => {}
        }
    }
    if info.video_streams.is_empty() {
        bail!("The file contains no video");
    }
    Ok(info)
}

impl ProbeStream {
    fn has_disposition(&self, name: &str) -> bool {
        self.disposition.get(name) == Some(&1)
    }

    fn tag(&self, name: &str) -> Option<String> {
        self.tags.iter().find(|(key, _)| key.eq_ignore_ascii_case(name)).map(|(_, value)| value.clone())
    }

    fn language(&self) -> Option<String> {
        self.tag("language").filter(|language| language != "und")
    }

    fn codec(&mut self) -> String {
        self.codec_name.take().unwrap_or_else(|| "unknown".into())
    }

    fn into_video(mut self) -> VideoStream {
        let dolby_vision_profile = self.side_data_list.iter().find_map(|data| data.dv_profile);
        let dynamic_range = match self.color_transfer.as_deref() {
            _ if dolby_vision_profile.is_some() => DynamicRange::DolbyVision,
            Some("smpte2084") => DynamicRange::Hdr10,
            Some("arib-std-b67") => DynamicRange::Hlg,
            _ => DynamicRange::Sdr,
        };

        VideoStream {
            index: self.index,
            codec: self.codec(),
            level: self.level.filter(|level| *level > 0),
            width: self.width.unwrap_or(0),
            height: self.height.unwrap_or(0),
            bit_depth: self.pix_fmt.as_deref().map_or(8, bit_depth),
            frame_rate: self.avg_frame_rate.as_deref().and_then(parse_frame_rate),
            dynamic_range,
            dolby_vision_profile,
            profile: self.profile,
        }
    }

    fn into_audio(mut self) -> AudioStream {
        AudioStream {
            index: self.index,
            codec: self.codec(),
            channels: self.channels.unwrap_or(0),
            language: self.language(),
            title: self.tag("title"),
            is_default: self.has_disposition("default"),
            profile: self.profile,
        }
    }

    fn into_subtitle(mut self) -> SubtitleStream {
        SubtitleStream {
            index: self.index,
            codec: self.codec(),
            language: self.language(),
            title: self.tag("title"),
            is_default: self.has_disposition("default"),
            is_forced: self.has_disposition("forced"),
        }
    }
}

fn parse_duration_ms(seconds: &str) -> Option<u64> {
    let seconds = seconds.parse().ok()?;
    u64::try_from(Duration::try_from_secs_f64(seconds).ok()?.as_millis()).ok()
}

/// Reads the bit depth from a pixel format like `yuv420p10le` or `p010le`.
fn bit_depth(pixel_format: &str) -> u8 {
    let format = pixel_format.trim_end_matches("le").trim_end_matches("be");
    [10, 12, 14, 16].into_iter().find(|depth| format.ends_with(&format!("p{depth}")) || format == format!("p0{depth}")).unwrap_or(8)
}

fn parse_frame_rate(fraction: &str) -> Option<f64> {
    let (numerator, denominator) = fraction.split_once('/')?;
    let frame_rate = numerator.parse::<f64>().ok()? / denominator.parse::<f64>().ok()?;
    (frame_rate.is_finite() && frame_rate > 0.0).then_some(frame_rate)
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use serde_json::json;
    use tempfile::{TempDir, tempdir};

    use super::*;

    async fn create_video() -> (TempDir, PathBuf) {
        let folder = tempdir().unwrap();
        let path = folder.path().join("video.mkv");
        let status = Command::new("ffmpeg")
            .args(["-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=24:duration=2"])
            .args(["-f", "lavfi", "-i", "sine=duration=2", "-f", "lavfi", "-i", "sine=duration=2", "-map", "0", "-map", "1", "-map", "2"])
            .args(["-c:v", "libx264", "-pix_fmt", "yuv420p10le", "-c:a", "aac"])
            .args(["-metadata:s:a:0", "language=ger", "-metadata:s:a:1", "language=eng", "-metadata:s:a:1", "title=Commentary"])
            .args(["-disposition:a:0", "default"])
            .arg(&path)
            .status()
            .await
            .unwrap();
        assert!(status.success());
        (folder, path)
    }

    #[tokio::test]
    async fn reads_a_video() {
        let (_folder, path) = create_video().await;

        let info = probe(Path::new("ffprobe"), &path).await.unwrap();

        assert_eq!(info.container, "matroska,webm");
        assert!((1900..2200).contains(&info.duration_ms));
        let video = &info.video_streams[0];
        assert_eq!((video.codec.as_str(), video.width, video.height, video.bit_depth), ("h264", 320, 180, 10));
        assert_eq!((video.frame_rate, video.dynamic_range), (Some(24.0), DynamicRange::Sdr));
        let languages: Vec<_> = info.audio_streams.iter().map(|audio| (audio.language.as_deref(), audio.is_default)).collect();
        assert_eq!(languages, [(Some("ger"), true), (Some("eng"), false)]);
        assert_eq!(info.audio_streams[1].title.as_deref(), Some("Commentary"));
    }

    #[tokio::test]
    async fn fails_for_a_damaged_file() {
        let folder = tempdir().unwrap();
        let path = folder.path().join("video.mkv");
        std::fs::write(&path, "no video").unwrap();

        assert!(probe(Path::new("ffprobe"), &path).await.is_err());
    }

    #[test]
    fn reads_hdr_and_skips_covers() {
        let output = json!({
            "format": { "format_name": "matroska,webm", "duration": "60.5" },
            "streams": [
                { "index": 0, "codec_type": "video", "codec_name": "mjpeg", "disposition": { "attached_pic": 1 } },
                { "index": 1, "codec_type": "video", "codec_name": "hevc", "pix_fmt": "yuv420p10le", "color_transfer": "smpte2084" },
                { "index": 2, "codec_type": "video", "codec_name": "hevc", "side_data_list": [{ "dv_profile": 8 }, {}] },
                { "index": 3, "codec_type": "subtitle", "codec_name": "ass", "disposition": { "forced": 1 }, "tags": { "LANGUAGE": "und" } },
            ],
        });

        let info = parse(output.to_string().as_bytes()).unwrap();

        assert_eq!(info.duration_ms, 60_500);
        let ranges: Vec<_> = info.video_streams.iter().map(|video| (video.index, video.dynamic_range)).collect();
        assert_eq!(ranges, [(1, DynamicRange::Hdr10), (2, DynamicRange::DolbyVision)]);
        assert_eq!((info.subtitle_streams[0].is_forced, &info.subtitle_streams[0].language), (true, &None));
    }

    #[test]
    fn reads_the_bit_depth() {
        for (pixel_format, depth) in [("yuv420p", 8), ("yuv420p10le", 10), ("p010le", 10), ("yuv444p12be", 12), ("yuvj420p", 8)] {
            assert_eq!(bit_depth(pixel_format), depth, "{pixel_format}");
        }
    }
}
