//! Copies or converts video and audio, and cuts both into the segments of a plan.
//!
//! ffmpeg writes one continuous stream to a pipe and Kodiac cuts it. The segmentation of ffmpeg itself counts from the
//! position where ffmpeg starts, so its segments would not match the playlist after a seek.

use std::{
    collections::VecDeque,
    path::{Path, PathBuf},
    process::Stdio,
    sync::Arc,
    time::Duration,
};

use anyhow::{Context, bail, ensure};
use bytes::Bytes;
use tokio::{
    io::{AsyncBufReadExt, BufReader},
    process::{Child, ChildStdout, Command},
    task::JoinHandle,
    time::timeout,
};

use crate::playback::{
    convert::{self, Encoder, VideoFormat},
    mp4::{self, OutputSample, OutputTrack, Sample, Track, Tracks},
    plan::{Plan, TICKS_PER_SECOND, from_seconds, to_seconds},
    token::{AudioMode, HlsSelection},
};

const PIPE_BUFFER_SIZE: usize = 256 * 1024;
const EXIT_TIMEOUT: Duration = Duration::from_secs(10);
/// Timestamps in MKV files are rounded to milliseconds.
const TOLERANCE: i64 = 5 * TICKS_PER_SECOND / 1000;

const AUDIO_SAMPLE_RATE: i64 = 48_000;
const AAC_FRAME_SIZE: u32 = 1024;
/// AAC frames without sound: one element per channel or pair of channels, each without any frequency bands
const SILENT_STEREO_FRAME: &[u8] = &[0x21, 0, 0, 0, 0, 0x1C];
const SILENT_SURROUND_FRAME: &[u8] = &[0, 0, 0, 0x01, 0x08, 0, 0, 0, 0, 0x23, 0, 0, 0, 0, 0x0C, 0, 0, 0, 0xE0];
/// ffmpeg starts earlier than necessary, because decoders and encoders need some audio before their output is right.
const LEAD_TIME: f64 = 0.5;
const AUDIO_LEAD_TIME: f64 = 0.25;
/// Dialogue is mostly in the center channel, so it gets louder than the others. `<` lowers the sum of the channels that
/// the file has, so that loud scenes are not distorted. The options of `aresample` for this are not reliable: since
/// ffmpeg 8, levels in the file replace them, and those make dialogue quieter.
const STEREO_DOWNMIX: &str = "pan=stereo|FL<FL+1.25*FC+0.5*BL+0.5*SL+0.35*BC+FLC|FR<FR+1.25*FC+0.5*BR+0.5*SR+0.35*BC+FRC,";
/// Only changes sound with more than 5.1 channels
const SURROUND_DOWNMIX: &str = "surround_mix_level=0.5:rematrix_maxval=1";

#[derive(Clone, Debug)]
pub struct Source {
    pub file: PathBuf,
    pub selection: HlsSelection,
    /// Only for converted video
    pub video_format: Option<VideoFormat>,
}

pub struct Segment {
    pub index: usize,
    pub tracks: Vec<OutputTrack>,
}

pub enum Output {
    /// Describes the tracks. Does not depend on the segment at which ffmpeg starts.
    Init(Bytes),
    Segment(Segment),
}

/// Dropping the remuxer stops ffmpeg. As long as nobody asks for output, ffmpeg waits because the pipe is full.
pub struct Remuxer {
    process: Child,
    output: BufReader<ChildStdout>,
    errors: JoinHandle<String>,
    plan: Arc<Plan>,
    first_segment: usize,
    silent_frame: Option<Bytes>,
    file_type: Bytes,
    segmenter: Option<Segmenter>,
    pending_moof: Option<Bytes>,
}

impl Remuxer {
    pub fn start(ffmpeg_path: &Path, source: &Source, encoder: Encoder, plan: Arc<Plan>, first_segment: usize) -> anyhow::Result<Self> {
        let mut command = Command::new(ffmpeg_path);
        let conversion = source.selection.video_conversion.as_ref();
        if encoder == Encoder::Nvidia
            && let Some(gpu) = conversion.and_then(|conversion| conversion.device.as_ref())
        {
            // The order of several GPUs can change, their IDs stay the same
            command.env("CUDA_VISIBLE_DEVICES", gpu);
        }
        let mut process = command
            .args(arguments(source, encoder, &plan, first_segment))
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .context("Cannot run ffmpeg")?;
        let output = process.stdout.take().context("ffmpeg has no output")?;
        let errors = process.stderr.take().context("ffmpeg has no error output")?;

        // ffmpeg blocks if nobody reads its messages
        let errors = tokio::spawn(async move {
            let mut last = String::new();
            let mut lines = BufReader::new(errors).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                tracing::debug!(line, "Message of ffmpeg");
                last = line;
            }
            last
        });
        Ok(Self {
            process,
            output: BufReader::with_capacity(PIPE_BUFFER_SIZE, output),
            errors,
            plan,
            first_segment,
            silent_frame: source.selection.audio.as_ref().and_then(|audio| silent_frame(audio.mode)),
            file_type: Bytes::new(),
            segmenter: None,
            pending_moof: None,
        })
    }

    pub async fn next(&mut self) -> anyhow::Result<Option<Output>> {
        loop {
            if let Some(segment) = self.segmenter.as_mut().and_then(Segmenter::take) {
                return Ok(Some(Output::Segment(segment)));
            }
            let Some((kind, data)) = mp4::read_box(&mut self.output).await? else {
                let Some(segmenter) = self.segmenter.as_mut().filter(|segmenter| !segmenter.is_finished) else {
                    return self.check_exit().await.map(|()| None);
                };
                segmenter.is_finished = true;
                continue;
            };
            match &kind {
                b"ftyp" => self.file_type = data,
                b"moov" => {
                    let tracks = mp4::read_tracks(&data)?;
                    self.segmenter = Some(Segmenter::new(self.plan.clone(), tracks, self.first_segment, self.silent_frame.clone())?);
                    return Ok(Some(Output::Init([&self.file_type, &data].map(Bytes::as_ref).concat().into())));
                }
                b"moof" => self.pending_moof = Some(data),
                b"mdat" => {
                    let moof = self.pending_moof.take().context("Unexpected data")?;
                    let segmenter = self.segmenter.as_mut().context("The description of the tracks is missing")?;
                    for sample in mp4::read_samples(&moof, &data)? {
                        segmenter.push(sample);
                    }
                }
                _ => {}
            }
        }
    }

    async fn check_exit(&mut self) -> anyhow::Result<()> {
        let status = timeout(EXIT_TIMEOUT, self.process.wait()).await.context("ffmpeg does not exit")??;
        if !status.success() || self.segmenter.is_none() {
            let message = (&mut self.errors).await.unwrap_or_default();
            bail!("ffmpeg failed with {status}: {message}");
        }
        Ok(())
    }
}

fn arguments(
    Source { file, selection, video_format }: &Source,
    encoder: Encoder,
    plan: &Plan,
    first_segment: usize,
) -> Vec<std::ffi::OsString> {
    let start = to_seconds(plan.origin + plan.start(first_segment));
    let mut arguments: Vec<std::ffi::OsString> = Vec::new();
    let mut add = |values: &[&str]| arguments.extend(values.iter().map(Into::into));

    add(&["-hide_banner", "-loglevel", "error", "-nostdin", "-protocol_whitelist", "file"]);
    if first_segment > 0 {
        // Jumps to the last keyframe before this time
        add(&["-noaccurate_seek", "-seek_timestamp", "1", "-ss", &format!("{:.6}", (start - LEAD_TIME).max(0.0))]);
    }
    if video_format.is_some() {
        add(convert::input_arguments(encoder));
    }
    add(&["-i"]);
    arguments.push(file.into());

    let mut add = |values: &[&str]| arguments.extend(values.iter().map(Into::into));
    add(&["-map", &format!("0:{}", selection.video_index)]);
    if let (Some(conversion), Some(format)) = (&selection.video_conversion, video_format) {
        for argument in convert::arguments(encoder, conversion, format, plan, first_segment) {
            add(&[&argument]);
        }
    } else {
        add(&["-c:v", "copy"]);
        if selection.video_codec == "hevc" {
            // Safari does not play the default tag `hev1`
            add(&["-tag:v", "hvc1"]);
        }
    }
    if let Some(audio) = &selection.audio {
        add(&["-map", &format!("0:{}", audio.index)]);
        match audio.mode {
            AudioMode::Copy => add(&["-c:a", "copy"]),
            AudioMode::Stereo => add(&["-c:a", "aac", "-b:a", "256k", "-af", &audio_filter(STEREO_DOWNMIX, "stereo", start)]),
            AudioMode::Surround => add(&["-c:a", "aac", "-b:a", "512k", "-af", &audio_filter("", "5.1", start)]),
        }
    }
    add(&["-map_metadata", "-1", "-map_chapters", "-1"]);
    // Keeps the timestamps of the file, so that all segments fit together
    add(&["-copyts", "-avoid_negative_ts", "disabled", "-video_track_timescale", &TICKS_PER_SECOND.to_string()]);
    add(&["-f", "mp4", "-strict", "experimental", "-use_editlist", "0", "-frag_duration", "500000"]);
    add(&["-movflags", "+frag_keyframe+delay_moov+default_base_moof+frag_discont", "pipe:1"]);
    arguments
}

/// The last filter starts the audio at a multiple of the frame size and fills gaps. This way, frames have the same
/// position no matter where ffmpeg starts, and segments of different ffmpeg processes fit together without a click.
fn audio_filter(downmix: &str, channel_layout: &str, start: f64) -> String {
    let start = from_seconds((start - AUDIO_LEAD_TIME).max(0.0)) * AUDIO_SAMPLE_RATE / TICKS_PER_SECOND;
    let frame_size = i64::from(AAC_FRAME_SIZE);
    let first_sample = start / frame_size * frame_size;
    format!(
        "{downmix}aresample={AUDIO_SAMPLE_RATE}:{SURROUND_DOWNMIX},\
         aformat=sample_fmts=fltp:sample_rates={AUDIO_SAMPLE_RATE}:channel_layouts={channel_layout},\
         aresample=async=1:first_pts={first_sample}"
    )
}

/// Copied audio can have any format, so there is no silence for it.
fn silent_frame(mode: AudioMode) -> Option<Bytes> {
    match mode {
        AudioMode::Copy => None,
        AudioMode::Stereo => Some(Bytes::from_static(SILENT_STEREO_FRAME)),
        AudioMode::Surround => Some(Bytes::from_static(SILENT_SURROUND_FRAME)),
    }
}

/// Assigns the samples to segments. The result only depends on the timestamps, not on the start of ffmpeg.
struct Segmenter {
    plan: Arc<Plan>,
    tracks: Tracks,
    next: usize,
    /// Segments with video, beginning with `next`. Empty until the first keyframe of that segment.
    video: VecDeque<Vec<Sample>>,
    audio: VecDeque<Sample>,
    silent_frame: Option<Bytes>,
    is_finished: bool,
}

impl Segmenter {
    fn new(plan: Arc<Plan>, tracks: Tracks, first_segment: usize, silent_frame: Option<Bytes>) -> anyhow::Result<Self> {
        ensure!(i64::from(tracks.video.timescale) == TICKS_PER_SECOND, "Unexpected time scale");
        Ok(Self { plan, tracks, next: first_segment, video: VecDeque::new(), audio: VecDeque::new(), silent_frame, is_finished: false })
    }

    fn push(&mut self, mut sample: Sample) {
        if sample.track_id == self.tracks.video.id {
            sample.pts -= self.plan.origin;
            if sample.is_keyframe {
                let segment = self.plan.segment_at(sample.pts + TOLERANCE);
                let is_first = self.video.is_empty();
                if segment < self.next || (is_first && sample.pts + TOLERANCE < self.plan.start(self.next)) {
                    return;
                }
                while self.next + self.video.len() <= segment {
                    self.video.push_back(Vec::new());
                }
            }
            if let Some(segment) = self.video.back_mut() {
                segment.push(sample);
            }
        } else if let Some(track) = self.tracks.audio.filter(|track| track.id == sample.track_id) {
            sample.pts -= rescale(self.plan.origin, TICKS_PER_SECOND, track.timescale.into());
            if Self::audio_ticks(track, &sample) >= self.plan.start(self.next) {
                self.audio.push_back(sample);
            }
        }
    }

    /// Returns the next segment as soon as it is complete.
    fn take(&mut self) -> Option<Segment> {
        if self.next >= self.plan.segment_count() || self.video.is_empty() {
            return None;
        }
        // The last segment contains everything up to the end
        let end = if self.next + 1 == self.plan.segment_count() { i64::MAX } else { self.plan.start(self.next + 1) };
        if !self.is_finished {
            let has_audio = match (self.tracks.audio, self.audio.back()) {
                (None, _) => true,
                (Some(track), Some(last)) => Self::audio_ticks(track, last) >= end,
                (Some(_), None) => false,
            };
            // Without audio for a whole segment, the audio has a gap or is shorter than the video. ffmpeg only fills the gap
            // once it reaches the end of it, which can be minutes later.
            let is_complete = end < i64::MAX && self.video.len() > 1 && (has_audio || self.video.len() > 2);
            if !is_complete {
                return None;
            }
        }

        let mut tracks = Vec::new();
        let video = self.video.pop_front().filter(|samples| !samples.is_empty());
        tracks.extend(video.map(|samples| video_track(self.tracks.video, samples, end)));
        if let Some(track) = self.tracks.audio {
            self.fill_with_silence(track);
            let count = self.audio.iter().take_while(|sample| Self::audio_ticks(track, sample) < end).count();
            let samples: Vec<_> = self.audio.drain(..count).collect();
            tracks.extend((!samples.is_empty()).then(|| audio_track(track, samples)));
        }
        let index = self.next;
        self.next += 1;
        Some(Segment { index, tracks })
    }

    /// Adds the missing audio of the next segment, because Chrome stops at gaps.
    fn fill_with_silence(&mut self, track: Track) {
        let Some(silent_frame) = &self.silent_frame else { return };
        let frame_size = i64::from(AAC_FRAME_SIZE);
        let to_samples = |ticks| rescale(ticks, TICKS_PER_SECOND, track.timescale.into());
        let end = to_samples(self.plan.start(self.next + 1));
        let mut pts = self.audio.back().map_or_else(
            || {
                // All frames start at a multiple of the frame size in the file, see `audio_filter`
                let origin = to_samples(self.plan.origin);
                let start = -to_samples(-self.plan.start(self.next));
                -(-(start + origin)).div_euclid(frame_size) * frame_size - origin
            },
            |last| last.pts + frame_size,
        );
        while pts < end {
            self.audio.push_back(Sample {
                track_id: track.id,
                pts,
                duration: AAC_FRAME_SIZE,
                is_keyframe: true,
                data: silent_frame.clone(),
            });
            pts += frame_size;
        }
    }

    fn audio_ticks(track: Track, sample: &Sample) -> i64 {
        rescale(sample.pts, track.timescale.into(), TICKS_PER_SECOND)
    }
}

fn rescale(value: i64, from: i64, to: i64) -> i64 {
    (value * to).div_euclid(from)
}

/// Uses the sorted presentation times as decode times. This way, they don't depend on how ffmpeg guesses them, which
/// differs depending on its start, and each segment starts exactly at its keyframe.
fn video_track(track: Track, samples: Vec<Sample>, end: i64) -> OutputTrack {
    let mut times: Vec<_> = samples.iter().map(|sample| sample.pts.max(0)).collect();
    times.sort_unstable();
    let last_duration = samples.last().map_or(0, |sample| i64::from(sample.duration));
    let last = times.last().copied().unwrap_or(0);
    times.push(if last < end && end < i64::MAX { end } else { last + last_duration });

    let output = samples.into_iter().zip(times.windows(2)).map(|(sample, times)| OutputSample {
        duration: u32::try_from(times[1] - times[0]).unwrap_or(0),
        composition_offset: i32::try_from(sample.pts.max(0) - times[0]).unwrap_or(0),
        is_keyframe: sample.is_keyframe,
        data: sample.data,
    });
    OutputTrack { id: track.id, samples: output.collect(), decode_time: times[0].unsigned_abs() }
}

fn audio_track(track: Track, samples: Vec<Sample>) -> OutputTrack {
    let decode_time = samples.first().map_or(0, |sample| sample.pts.max(0).unsigned_abs());
    let next_times: Vec<_> = samples.iter().skip(1).map(|sample| sample.pts).collect();
    let output = samples.into_iter().enumerate().map(|(index, sample)| OutputSample {
        duration: next_times.get(index).and_then(|next| u32::try_from(next - sample.pts).ok()).unwrap_or(sample.duration),
        composition_offset: 0,
        is_keyframe: true,
        data: sample.data,
    });
    OutputTrack { id: track.id, samples: output.collect(), decode_time }
}
