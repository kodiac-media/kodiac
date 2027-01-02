//! Converts video to H.264, for devices that cannot play the original.
//!
//! The output has a constant frame rate. This way, the start of every segment is known in advance, and a process that
//! starts in the middle creates the same segments as one that starts at the beginning.

use std::{path::Path, process::Stdio, time::Duration};

use anyhow::{Context, ensure};
use serde::Deserialize;
use tokio::{process::Command, time::timeout};

use crate::playback::{
    plan::{FrameRate, Plan, from_seconds, to_seconds},
    token::VideoConversion,
};

const PROBE_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_FRAME_RATE: f64 = 60.0;
const DEFAULT_FRAME_RATE: FrameRate = FrameRate { numerator: 25, denominator: 1 };
/// The video is often a little shorter than the file. Its last picture stays visible for at most this time.
const MAX_PADDING_SECONDS: u32 = 10;

#[derive(Clone, Debug, PartialEq)]
pub struct VideoFormat {
    pub frame_rate: FrameRate,
    pub is_interlaced: bool,
    /// Timestamp at which playback starts, in ticks of the plan
    pub origin: i64,
    pub duration: i64,
}

#[derive(Deserialize)]
struct ProbeOutput {
    format: ProbeFormat,
    streams: Vec<ProbeStream>,
}

#[derive(Deserialize)]
struct ProbeFormat {
    format_name: String,
    duration: Option<String>,
}

#[derive(Deserialize)]
struct ProbeStream {
    r_frame_rate: Option<String>,
    avg_frame_rate: Option<String>,
    field_order: Option<String>,
    start_time: Option<String>,
}

pub async fn probe(ffprobe_path: &Path, file: &Path, video_index: u32) -> anyhow::Result<VideoFormat> {
    let output = Command::new(ffprobe_path)
        .args(["-v", "error", "-protocol_whitelist", "file", "-select_streams", &video_index.to_string()])
        .args(["-show_entries", "format=format_name,duration:stream=r_frame_rate,avg_frame_rate,field_order,start_time"])
        .args(["-print_format", "json", "-i"])
        .arg(file)
        .stdin(Stdio::null())
        .kill_on_drop(true)
        .output();
    let output = timeout(PROBE_TIMEOUT, output).await.context("ffprobe timed out")?.context("Cannot run ffprobe")?;
    ensure!(output.status.success(), "ffprobe cannot read the file");
    parse(&output.stdout)
}

fn parse(output: &[u8]) -> anyhow::Result<VideoFormat> {
    let ProbeOutput { format, streams } = serde_json::from_slice(output).context("Unexpected output of ffprobe")?;
    let stream = streams.into_iter().next().context("The file has no such stream")?;
    let seconds = |value: Option<String>| value.and_then(|value| value.parse().ok()).map(from_seconds);
    let duration = seconds(format.duration).filter(|duration| *duration > 0).context("The duration is missing")?;
    // Only recordings of streams don't start at zero. In other files, the video may start a little later than the audio.
    let starts_at_zero = format.format_name.split(',').any(|name| name == "matroska" || name == "mp4");
    Ok(VideoFormat {
        frame_rate: pick_frame_rate(stream.r_frame_rate.as_deref(), stream.avg_frame_rate.as_deref()),
        is_interlaced: stream.field_order.is_some_and(|order| matches!(order.as_str(), "tt" | "bb" | "tb" | "bt")),
        origin: if starts_at_zero { 0 } else { seconds(stream.start_time).unwrap_or(0) },
        duration,
    })
}

/// The base rate is exact, but too high for interlaced videos and for videos with a variable frame rate.
fn pick_frame_rate(base: Option<&str>, average: Option<&str>) -> FrameRate {
    let [base, average] = [base, average].map(|rate| rate.and_then(FrameRate::parse));
    let rate = match (base, average) {
        (Some(base), Some(average)) if base.per_second() > 1.9 * average.per_second() => average,
        (Some(rate), _) | (None, Some(rate)) => rate,
        (None, None) => DEFAULT_FRAME_RATE,
    };
    let divisor = [1, 2, 4].into_iter().find(|divisor| rate.per_second() / f64::from(*divisor) <= MAX_FRAME_RATE + 0.1);
    divisor.map_or(DEFAULT_FRAME_RATE, |divisor| FrameRate { denominator: rate.denominator * i64::from(divisor), ..rate })
}

/// Options of ffmpeg that create the video from the start of the segment.
pub fn arguments(conversion: VideoConversion, format: &VideoFormat, plan: &Plan, first_segment: usize) -> Vec<String> {
    let frames_per_segment = format.frame_rate.frames_per_segment().to_string();
    let max_bit_rate = max_bit_rate(conversion.max_height);
    let arguments = [
        ["-vf", &filter(conversion, format, plan, first_segment)],
        ["-c:v", "libx264"],
        ["-preset", "veryfast"],
        ["-profile:v", "high"],
        ["-crf", "22"],
        ["-maxrate", &format!("{max_bit_rate}k")],
        ["-bufsize", &format!("{}k", 2 * max_bit_rate)],
        // The first frame is the start of a segment, so that each segment starts with a keyframe
        ["-g", &frames_per_segment],
        ["-keyint_min", &frames_per_segment],
        ["-sc_threshold", "0"],
    ];
    arguments.iter().flatten().map(ToString::to_string).collect()
}

fn filter(VideoConversion { max_height }: VideoConversion, format: &VideoFormat, plan: &Plan, first_segment: usize) -> String {
    let deinterlace = if format.is_interlaced { "bwdif=mode=send_frame," } else { "" };
    let FrameRate { numerator, denominator } = format.frame_rate;
    let half_frame = 0.5 / format.frame_rate.per_second();
    let start = to_seconds(plan.origin + plan.start(first_segment));
    let end = to_seconds(plan.origin + plan.start(plan.segment_count())) - half_frame;
    let max_width = max_height * 16 / 9;
    format!(
        "{deinterlace}fps={numerator}/{denominator}:start_time={start:.6},\
         tpad=stop_mode=clone:stop_duration={MAX_PADDING_SECONDS},trim=end={end:.6},\
         scale=w='min(iw,if(gte(iw,ih),{max_width},{max_height}))':h='min(ih,if(gte(iw,ih),{max_height},{max_width}))'\
         :force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p"
    )
}

/// In kilobits per second
fn max_bit_rate(max_height: u32) -> u32 {
    match max_height {
        0..=480 => 2_500,
        481..=720 => 5_000,
        _ => 10_000,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_the_frame_rate() {
        for (base, average, expected) in [
            ("24000/1001", "24000/1001", (24_000, 1_001)),
            ("25/1", "0/0", (25, 1)),
            // Interlaced
            ("50/1", "25/1", (25, 1)),
            // Variable
            ("90000/1", "30/1", (30, 1)),
            ("120/1", "120/1", (120, 2)),
            ("60000/1001", "60000/1001", (60_000, 1_001)),
            ("0/0", "0/0", (25, 1)),
            ("90000/1", "0/0", (25, 1)),
        ] {
            let FrameRate { numerator, denominator } = pick_frame_rate(Some(base), Some(average));
            assert_eq!((numerator, denominator), expected, "{base} {average}");
        }
    }

    #[test]
    fn reads_the_output_of_ffprobe() {
        let output = |format: &str| {
            format!(
                r#"{{"streams": [{{"r_frame_rate": "50/1", "avg_frame_rate": "25/1", "field_order": "tt", "start_time": "1.400000"}}],
                    "format": {{"format_name": "{format}", "duration": "20.000000"}}}}"#
            )
        };

        let recording = parse(output("mpegts").as_bytes()).unwrap();
        assert_eq!((recording.origin, recording.duration, recording.is_interlaced), (126_000, 1_800_000, true));
        assert_eq!(parse(output("matroska,webm").as_bytes()).unwrap().origin, 0);
        assert!(parse(br#"{"streams": [{}], "format": {"format_name": "mpegts"}}"#).is_err());
    }
}
