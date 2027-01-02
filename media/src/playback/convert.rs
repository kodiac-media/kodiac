//! Converts video to H.264, for devices that cannot play the original.
//!
//! The output has a constant frame rate. This way, the start of every segment is known in advance, and a process that
//! starts in the middle creates the same segments as one that starts at the beginning.

use std::{path::Path, process::Stdio, time::Duration};

use anyhow::{Context, ensure};
use serde::{Deserialize, Serialize};
use tokio::{process::Command, time::timeout};

use crate::playback::{
    plan::{FrameRate, Plan, from_seconds, to_seconds},
    token::{ConversionQuality, VideoConversion},
};

const PROBE_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_FRAME_RATE: f64 = 60.1;
const DEFAULT_FRAME_RATE: FrameRate = FrameRate { numerator: 25, denominator: 1 };
const HIGHEST_COMMON_FRAME_RATE: FrameRate = FrameRate { numerator: 60_000, denominator: 1_001 };
const COMMON_FRAME_RATES: [FrameRate; 8] = [
    FrameRate { numerator: 24_000, denominator: 1_001 },
    FrameRate { numerator: 24, denominator: 1 },
    FrameRate { numerator: 25, denominator: 1 },
    FrameRate { numerator: 30_000, denominator: 1_001 },
    FrameRate { numerator: 30, denominator: 1 },
    FrameRate { numerator: 50, denominator: 1 },
    HIGHEST_COMMON_FRAME_RATE,
    FrameRate { numerator: 60, denominator: 1 },
];
/// The video is often a little shorter than the file. Its last picture stays visible for at most this time.
const MAX_PADDING_SECONDS: u32 = 10;

const NVIDIA_INPUT: [&str; 10] = [
    "-init_hw_device",
    "cuda=gpu",
    "-filter_hw_device",
    "gpu",
    "-hwaccel",
    "cuda",
    "-hwaccel_device",
    "gpu",
    "-hwaccel_output_format",
    "cuda",
];
const ENCODER_TEST_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Encoder {
    Cpu,
    Nvidia,
}

impl Encoder {
    /// Converts a few pictures to find out whether everything works that is needed for playback: driver, filters and encoder.
    pub async fn detect(ffmpeg_path: &Path) -> Self {
        let filter = picture_filter(Self::Nvidia, 720, false);
        let output = Command::new(ffmpeg_path)
            .args(["-hide_banner", "-loglevel", "error", "-nostdin", "-init_hw_device", "cuda=gpu", "-filter_hw_device", "gpu"])
            .args(["-f", "lavfi", "-i", "color=size=1920x1080:rate=25,format=p010le", "-frames:v", "5"])
            .args(["-vf", &filter, "-c:v", "h264_nvenc", "-f", "null", "-"])
            .stdin(Stdio::null())
            .kill_on_drop(true)
            .output();
        match timeout(ENCODER_TEST_TIMEOUT, output).await {
            Ok(Ok(output)) if output.status.success() => Self::Nvidia,
            Ok(Ok(output)) => {
                let message = String::from_utf8_lossy(&output.stderr);
                tracing::info!(reason = message.lines().next(), "Cannot convert video with an NVIDIA GPU, using the CPU");
                Self::Cpu
            }
            _ => Self::Cpu,
        }
    }
}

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

/// ffprobe knows two rates. The base rate fits to the timestamps of all frames, the average rate counts the frames.
fn pick_frame_rate(base: Option<&str>, average: Option<&str>) -> FrameRate {
    let [base, average] = [base, average].map(|rate| rate.and_then(FrameRate::parse));
    if let (Some(base), Some(average)) = (base, average)
        // Interlaced videos have two fields per frame
        && is_close(base, average, 2.0)
    {
        return average;
    }
    let Some(rate) = base.or(average) else { return DEFAULT_FRAME_RATE };
    let find_common = |rate: FrameRate| COMMON_FRAME_RATES.into_iter().find(|common| is_close(*common, rate, 1.0));
    find_common(rate).or_else(|| average.and_then(find_common)).unwrap_or_else(|| limit_frame_rate(rate))
}

fn is_close(rate: FrameRate, other: FrameRate, factor: f64) -> bool {
    (rate.per_second() / (factor * other.per_second()) - 1.0).abs() < 0.0005
}

fn limit_frame_rate(rate: FrameRate) -> FrameRate {
    let divisor = [1, 2, 4].into_iter().find(|divisor| rate.per_second() / f64::from(*divisor) <= MAX_FRAME_RATE);
    match divisor {
        Some(divisor) if matches!(rate.denominator, 1 | 1_001) => FrameRate { denominator: rate.denominator * i64::from(divisor), ..rate },
        // Videos that switch between 24 and 30 frames have an odd rate. With more frames, both stay smooth.
        _ => HIGHEST_COMMON_FRAME_RATE,
    }
}

/// Options of ffmpeg in front of the input
pub fn input_arguments(encoder: Encoder) -> &'static [&'static str] {
    match encoder {
        Encoder::Cpu => &[],
        Encoder::Nvidia => &NVIDIA_INPUT,
    }
}

/// Options of ffmpeg that create the video from the start of the segment.
pub fn arguments(encoder: Encoder, conversion: &VideoConversion, format: &VideoFormat, plan: &Plan, first_segment: usize) -> Vec<String> {
    let filter =
        [timing_filter(format, plan, first_segment), picture_filter(encoder, conversion.max_height, format.is_interlaced)].join(",");
    let frames_per_segment = format.frame_rate.frames_per_segment().to_string();
    let max_bit_rate = max_bit_rate(conversion);
    let quality_level = quality_level(encoder, conversion.quality).to_string();
    let encoding: &[&str] = match encoder {
        // The first frame is the start of a segment, so that each segment starts with a keyframe
        Encoder::Cpu => {
            &["-c:v", "libx264", "-preset", "veryfast", "-crf", &quality_level, "-keyint_min", &frames_per_segment, "-sc_threshold", "0"]
        }
        Encoder::Nvidia => &["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", &quality_level, "-b:v", "0"],
    };
    let (max_rate, buffer_size) = (format!("{max_bit_rate}k"), format!("{}k", 2 * max_bit_rate));
    let limits = ["-profile:v", "high", "-g", &frames_per_segment, "-maxrate", &max_rate, "-bufsize", &buffer_size];
    ["-vf", &filter].iter().chain(encoding).chain(&limits).map(ToString::to_string).collect()
}

/// Creates a constant frame rate from the start of the segment to the end of the plan.
fn timing_filter(format: &VideoFormat, plan: &Plan, first_segment: usize) -> String {
    let FrameRate { numerator, denominator } = format.frame_rate;
    let half_frame = 0.5 / format.frame_rate.per_second();
    let start = to_seconds(plan.origin + plan.start(first_segment));
    let end = to_seconds(plan.origin + plan.start(plan.segment_count())) - half_frame;
    format!(
        "fps={numerator}/{denominator}:start_time={start:.6},\
         tpad=stop_mode=clone:stop_duration={MAX_PADDING_SECONDS},trim=end={end:.6}"
    )
}

fn picture_filter(encoder: Encoder, max_height: u32, is_interlaced: bool) -> String {
    let max_width = max_height * 16 / 9;
    let size = format!(
        "w='min(iw,if(gte(iw,ih),{max_width},{max_height}))':h='min(ih,if(gte(iw,ih),{max_height},{max_width}))'\
         :force_original_aspect_ratio=decrease:force_divisible_by=2"
    );
    match encoder {
        Encoder::Cpu => {
            let deinterlace = if is_interlaced { "bwdif=mode=send_frame," } else { "" };
            format!("{deinterlace}scale={size},format=yuv420p")
        }
        Encoder::Nvidia => {
            let deinterlace = if is_interlaced { "bwdif_cuda=mode=send_frame," } else { "" };
            // The GPU cannot decode every format. ffmpeg then decodes with the CPU, and the pictures have to be uploaded.
            format!("format=nv12|p010le|cuda,hwupload,{deinterlace}scale_cuda={size}:format=yuv420p")
        }
    }
}

/// Both encoders need fewer bits with a higher value.
fn quality_level(encoder: Encoder, quality: ConversionQuality) -> u32 {
    let balanced = match encoder {
        Encoder::Cpu => 22,
        Encoder::Nvidia => 23,
    };
    match quality {
        ConversionQuality::DataSaver => balanced + 4,
        ConversionQuality::Balanced => balanced,
        ConversionQuality::High => balanced - 3,
    }
}

/// In kilobits per second
fn max_bit_rate(VideoConversion { max_height, quality, .. }: &VideoConversion) -> u32 {
    let balanced = match max_height {
        0..=480 => 2_500,
        481..=720 => 5_000,
        _ => 10_000,
    };
    match quality {
        ConversionQuality::DataSaver => balanced * 6 / 10,
        ConversionQuality::Balanced => balanced,
        ConversionQuality::High => balanced * 16 / 10,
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
            // Timestamps in milliseconds
            ("1000/1", "23976/1000", (24_000, 1_001)),
            ("120/1", "30/1", (30, 1)),
            // Switches between 24 and 30 frames
            ("60000/1001", "26620/1000", (60_000, 1_001)),
            ("120000/1001", "26620/1000", (120_000, 2_002)),
            ("90000/1", "26620/1000", (60_000, 1_001)),
            ("13183/500", "13183/500", (60_000, 1_001)),
            ("120/1", "120/1", (120, 2)),
            ("15/1", "15/1", (15, 1)),
            ("2997/125", "2997/125", (24_000, 1_001)),
            ("24000/1001", "24390/1001", (24_000, 1_001)),
            ("0/0", "0/0", (25, 1)),
            ("90000/1", "0/0", (60_000, 1_001)),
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
