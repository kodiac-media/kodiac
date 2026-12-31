//! Finds the keyframes of a video.
//!
//! MKV and MP4 files contain an index, so that only a small part of the file has to be read. For all other files,
//! ffprobe has to read the whole file.

use std::{
    fs::File,
    io::{self, BufReader, Read, Seek, SeekFrom},
    path::Path,
    process::Stdio,
    time::Duration,
};

use anyhow::{Context, bail, ensure};
use bytes::Buf;
use tokio::{
    io::{AsyncBufReadExt, BufReader as AsyncBufReader},
    process::Command,
    time::timeout,
};

use crate::playback::{
    mp4,
    plan::{TICKS_PER_SECOND, from_seconds},
};

const SCAN_TIMEOUT: Duration = Duration::from_mins(10);
/// Protects against damaged files. The index of a long movie has a few megabytes.
const MAX_INDEX_SIZE: u64 = 256 * 1024 * 1024;
/// An index with larger gaps is incomplete. Segments would be too long to start quickly.
const MAX_GAP: i64 = 30 * TICKS_PER_SECOND;

/// All values in ticks of the plan
#[derive(Debug, PartialEq, Eq)]
pub struct KeyframeIndex {
    /// Timestamp at which playback starts. Only recordings of streams don't start at zero.
    pub origin: i64,
    /// Sorted timestamps
    pub keyframes: Vec<i64>,
    /// Counted from the origin
    pub duration: i64,
}

impl KeyframeIndex {
    fn new(mut keyframes: Vec<i64>, duration: i64) -> anyhow::Result<Self> {
        keyframes.sort_unstable();
        keyframes.dedup();
        ensure!(duration > 0, "The duration is missing");
        ensure!(!keyframes.is_empty(), "The index is empty");
        let borders = [&[0], keyframes.as_slice(), &[duration]].concat();
        ensure!(borders.windows(2).all(|pair| pair[1] - pair[0] <= MAX_GAP), "The index is incomplete");
        Ok(Self { origin: 0, keyframes, duration })
    }
}

pub async fn read(ffprobe_path: &Path, file: &Path, video_index: u32) -> anyhow::Result<KeyframeIndex> {
    let path = file.to_owned();
    match tokio::task::spawn_blocking(move || read_index(&path, video_index)).await? {
        Ok(index) => Ok(index),
        Err(reason) => {
            tracing::info!(reason = format!("{reason:#}"), "Cannot use the index of the file, reading the whole file");
            timeout(SCAN_TIMEOUT, scan(ffprobe_path, file, video_index)).await.context("Reading the whole file timed out")?
        }
    }
}

fn read_index(path: &Path, video_index: u32) -> anyhow::Result<KeyframeIndex> {
    let mut file = BufReader::new(File::open(path)?);
    let mut start = [0; 8];
    file.read_exact(&mut start)?;
    file.rewind()?;
    if start.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        matroska::read(&mut file, video_index)
    } else if &start[4..] == b"ftyp" {
        read_mp4(&mut file, video_index)
    } else {
        bail!("The container has no supported index")
    }
}

async fn scan(ffprobe_path: &Path, file: &Path, video_index: u32) -> anyhow::Result<KeyframeIndex> {
    let mut process = Command::new(ffprobe_path)
        .args(["-v", "error", "-protocol_whitelist", "file", "-select_streams", &video_index.to_string()])
        .args(["-show_entries", "packet=pts_time,flags", "-print_format", "csv=print_section=0", "-i"])
        .arg(file)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .context("Cannot run ffprobe")?;
    let output = process.stdout.take().context("ffprobe has no output")?;

    let mut keyframes = Vec::new();
    let mut end = 0;
    let mut lines = AsyncBufReader::new(output).lines();
    while let Some(line) = lines.next_line().await? {
        let Some((time, flags)) = line.split_once(',') else { continue };
        let Ok(time) = time.parse().map(from_seconds) else { continue };
        end = end.max(time);
        if flags.starts_with('K') {
            keyframes.push(time);
        }
    }
    let origin = *keyframes.iter().min().context("The file has no keyframes")?;
    keyframes.sort_unstable();
    Ok(KeyframeIndex { origin, keyframes, duration: end - origin })
}

fn read_limited(file: &mut impl Read, size: u64) -> anyhow::Result<Vec<u8>> {
    ensure!(size <= MAX_INDEX_SIZE, "The index is too large");
    let mut data = Vec::new();
    file.take(size).read_to_end(&mut data)?;
    ensure!(data.len() as u64 == size, "The file is incomplete");
    Ok(data)
}

fn rescale(value: i128, multiplier: i128, divisor: i128) -> anyhow::Result<i64> {
    ensure!(divisor > 0, "Invalid time scale");
    Ok(i64::try_from((value * multiplier + divisor / 2).div_euclid(divisor))?)
}

fn read_mp4(file: &mut (impl Read + Seek), video_index: u32) -> anyhow::Result<KeyframeIndex> {
    let moov = loop {
        let mut header = [0; 16];
        file.read_exact(&mut header[..8]).context("No `moov` box")?;
        let mut size = u64::from(u32::from_be_bytes(header[..4].try_into()?));
        let mut header_size = 8;
        if size == 1 {
            file.read_exact(&mut header[8..])?;
            size = u64::from_be_bytes(header[8..].try_into()?);
            header_size = 16;
        }
        let body_size = size.checked_sub(header_size).context("Unexpected size of a box")?;
        if &header[4..8] == b"moov" {
            break read_limited(file, body_size)?;
        }
        file.seek(SeekFrom::Current(i64::try_from(body_size)?))?;
    };
    ensure!(mp4::find(&moov, &[b"mvex"]).is_none(), "The MP4 is fragmented");

    let movie_timescale = i128::from(mp4::read_versioned(mp4::find(&moov, &[b"mvhd"]).context("No `mvhd` box")?, 12, 20)?);
    let track = mp4::boxes(&moov).filter(|(kind, _)| kind == b"trak").nth(video_index as usize).context("No such track")?.1;
    let handler = mp4::find(track, &[b"mdia", b"hdlr"]).and_then(|handler| handler.get(8..12));
    ensure!(handler == Some(b"vide"), "The track contains no video");

    let media_header = mp4::find(track, &[b"mdia", b"mdhd"]).context("No `mdhd` box")?;
    let timescale = i128::from(mp4::read_versioned(media_header, 12, 20)?);
    let samples = mp4::find(track, &[b"mdia", b"minf", b"stbl"]).context("No `stbl` box")?;
    let (times, end) = read_sync_sample_times(samples)?;
    let offset = read_edit_offset(mp4::find(track, &[b"edts", b"elst"]), movie_timescale, timescale)?;

    let ticks = i128::from(TICKS_PER_SECOND);
    let to_ticks = |time: i64| rescale(i128::from(time) + offset, ticks, timescale);
    KeyframeIndex::new(times.into_iter().map(to_ticks).collect::<Result<_, _>>()?, to_ticks(end)?)
}

/// Returns the presentation times of the keyframes and the end of the track in the time scale of the track.
fn read_sync_sample_times(samples: &[u8]) -> anyhow::Result<(Vec<i64>, i64)> {
    let table = |kind: &[u8; 4]| -> anyhow::Result<Option<(u32, &[u8])>> {
        let Some(mut data) = mp4::find(samples, &[kind]) else { return Ok(None) };
        data.try_get_u32()?;
        Ok(Some((data.try_get_u32()?, data)))
    };

    let (sync_count, mut sync_samples) = table(b"stss")?.context("No list of keyframes")?;
    let (mut time_entries, mut durations) = table(b"stts")?.context("No `stts` box")?;
    let (mut offset_entries, mut offsets) = table(b"ctts")?.unwrap_or_default();

    // First sample, decode time and duration per sample of the current run with equal durations
    let (mut run_start, mut run_time, mut run_length, mut run_duration) = (1_i64, 0_i64, 0_i64, 0_i64);
    let (mut offset_start, mut offset_length, mut offset) = (1_i64, 0_i64, 0_i64);
    let mut times = Vec::new();
    for _ in 0..sync_count {
        let sample = i64::from(sync_samples.try_get_u32()?);
        while sample >= run_start + run_length {
            ensure!(time_entries > 0, "A keyframe has no time");
            time_entries -= 1;
            run_start += run_length;
            run_time += run_length * run_duration;
            run_length = durations.try_get_u32()?.into();
            run_duration = durations.try_get_u32()?.into();
        }
        while sample >= offset_start + offset_length && offset_entries > 0 {
            offset_entries -= 1;
            offset_start += offset_length;
            offset_length = offsets.try_get_u32()?.into();
            // Older files declare the offsets as unsigned, but values that large don't occur
            offset = offsets.try_get_i32()?.into();
        }
        times.push(run_time + (sample - run_start) * run_duration + offset);
    }

    let mut end = run_time + run_length * run_duration;
    for _ in 0..time_entries {
        end += i64::from(durations.try_get_u32()?) * i64::from(durations.try_get_u32()?);
    }
    Ok((times, end))
}

/// Returns the shift between the media and the presentation in the time scale of the track.
fn read_edit_offset(edit_list: Option<&[u8]>, movie_timescale: i128, timescale: i128) -> anyhow::Result<i128> {
    let Some(mut edits) = edit_list else { return Ok(0) };
    let version = edits.try_get_u32()? >> 24;
    let count = edits.try_get_u32()?;
    ensure!(movie_timescale > 0, "Invalid time scale");

    let mut offset = 0;
    for index in 0..count {
        let (duration, media_time) = if version == 1 {
            (i128::from(edits.try_get_u64()?), i128::from(edits.try_get_i64()?))
        } else {
            (i128::from(edits.try_get_u32()?), i128::from(edits.try_get_i32()?))
        };
        edits.try_get_u32()?;
        if media_time >= 0 {
            ensure!(index + 1 == count, "The track consists of several parts");
            return Ok(offset - media_time);
        }
        offset += duration * timescale / movie_timescale;
    }
    Ok(offset)
}

mod matroska {
    use super::{BufReader, Context, KeyframeIndex, Read, Seek, SeekFrom, TICKS_PER_SECOND, ensure, io, read_limited, rescale};

    const SEGMENT: u32 = 0x1853_8067;
    const SEEK_HEAD: u32 = 0x114D_9B74;
    const SEEK: u32 = 0x4DBB;
    const SEEK_ID: u32 = 0x53AB;
    const SEEK_POSITION: u32 = 0x53AC;
    const INFO: u32 = 0x1549_A966;
    const TIMESTAMP_SCALE: u32 = 0x2A_D7B1;
    const DURATION: u32 = 0x4489;
    const TRACKS: u32 = 0x1654_AE6B;
    const TRACK_ENTRY: u32 = 0xAE;
    const TRACK_NUMBER: u32 = 0xD7;
    const TRACK_TYPE: u32 = 0x83;
    const TRACK_TYPE_VIDEO: u64 = 1;
    const CUES: u32 = 0x1C53_BB6B;
    const CUE_POINT: u32 = 0xBB;
    const CUE_TIME: u32 = 0xB3;
    const CUE_TRACK_POSITIONS: u32 = 0xB7;
    const CUE_TRACK: u32 = 0xF7;
    const CLUSTER: u32 = 0x1F43_B675;

    const DEFAULT_TIMESTAMP_SCALE: u64 = 1_000_000;

    #[derive(Default)]
    struct Parts {
        info: Option<Vec<u8>>,
        tracks: Option<Vec<u8>>,
        cues: Option<Vec<u8>>,
        cues_position: Option<u64>,
    }

    pub fn read<R: Read + Seek>(file: &mut BufReader<R>, video_index: u32) -> anyhow::Result<KeyframeIndex> {
        let (_, size) = read_header(file)?.context("The file is empty")?;
        file.seek_relative(i64::try_from(size.context("Unexpected header")?)?)?;
        let (id, _) = read_header(file)?.context("No segment")?;
        ensure!(id == SEGMENT, "No segment");
        let segment_start = file.stream_position()?;

        let mut parts = Parts::default();
        read_parts(file, &mut parts)?;
        if parts.cues.is_none() {
            let position = parts.cues_position.context("The file has no index")?;
            file.seek(SeekFrom::Start(segment_start + position))?;
            read_parts(file, &mut parts)?;
        }

        let info = parts.info.context("No information about the segment")?;
        let scale = find_number(&info, TIMESTAMP_SCALE).unwrap_or(DEFAULT_TIMESTAMP_SCALE);
        let duration = elements(&info).find(|(id, _)| *id == DURATION).and_then(|(_, data)| read_float(data)).context("No duration")?;

        let tracks = parts.tracks.context("No tracks")?;
        let track = elements(&tracks).filter(|(id, _)| *id == TRACK_ENTRY).nth(video_index as usize).context("No such track")?.1;
        ensure!(find_number(track, TRACK_TYPE) == Some(TRACK_TYPE_VIDEO), "The track contains no video");
        let track_number = find_number(track, TRACK_NUMBER).context("No track number")?;

        let to_ticks = |time: u64| rescale(i128::from(time) * i128::from(scale), i128::from(TICKS_PER_SECOND), 1_000_000_000);
        let cues = parts.cues.context("The file has no index")?;
        let keyframes = elements(&cues)
            .filter(|(id, _)| *id == CUE_POINT)
            .filter(|(_, point)| {
                elements(point).any(|(id, positions)| id == CUE_TRACK_POSITIONS && find_number(positions, CUE_TRACK) == Some(track_number))
            })
            .filter_map(|(_, point)| find_number(point, CUE_TIME))
            .map(to_ticks)
            .collect::<Result<_, _>>()?;
        #[expect(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "The result is checked")]
        KeyframeIndex::new(keyframes, to_ticks(duration.max(0.0) as u64)?)
    }

    /// Reads all parts up to the first cluster, which contains the video itself.
    fn read_parts<R: Read + Seek>(file: &mut BufReader<R>, parts: &mut Parts) -> anyhow::Result<()> {
        while let Some((id, size)) = read_header(file)? {
            if id == CLUSTER {
                break;
            }
            let Some(size) = size else { break };
            match id {
                SEEK_HEAD => {
                    let seek_head = read_limited(file, size)?;
                    let position = elements(&seek_head)
                        .filter(|(id, _)| *id == SEEK)
                        .find(|(_, seek)| find_number(seek, SEEK_ID) == Some(CUES.into()))
                        .and_then(|(_, seek)| find_number(seek, SEEK_POSITION));
                    parts.cues_position = parts.cues_position.or(position);
                }
                INFO => parts.info = Some(read_limited(file, size)?),
                TRACKS => parts.tracks = Some(read_limited(file, size)?),
                CUES => {
                    parts.cues = Some(read_limited(file, size)?);
                    if parts.info.is_some() && parts.tracks.is_some() {
                        break;
                    }
                }
                _ => file.seek_relative(i64::try_from(size)?)?,
            }
        }
        Ok(())
    }

    /// Reads ID and size of an element. The size is missing if the file does not contain it, as in live recordings.
    fn read_header(reader: &mut impl Read) -> anyhow::Result<Option<(u32, Option<u64>)>> {
        let Some((id, _)) = read_variable(reader, false)? else { return Ok(None) };
        let (size, is_unknown) = read_variable(reader, true)?.context("The file is incomplete")?;
        Ok(Some((u32::try_from(id)?, (!is_unknown).then_some(size))))
    }

    /// Reads a number whose first byte contains its length. Also returns whether all bits are set, which means unknown.
    fn read_variable(reader: &mut impl Read, remove_marker: bool) -> anyhow::Result<Option<(u64, bool)>> {
        let mut first = [0];
        if let Err(error) = reader.read_exact(&mut first) {
            return if error.kind() == io::ErrorKind::UnexpectedEof { Ok(None) } else { Err(error.into()) };
        }
        let length = first[0].leading_zeros() + 1;
        ensure!(length <= 8, "Invalid number");
        let mask = u8::try_from(0xFF_u32 >> length)?;
        let mut value = u64::from(if remove_marker { first[0] & mask } else { first[0] });
        for _ in 1..length {
            let mut byte = [0];
            reader.read_exact(&mut byte)?;
            value = value << 8 | u64::from(byte[0]);
        }
        Ok(Some((value, value == (1 << (7 * length)) - 1)))
    }

    /// Iterates over the elements in `data`. Stops at the first damaged one.
    fn elements(mut data: &[u8]) -> impl Iterator<Item = (u32, &[u8])> {
        std::iter::from_fn(move || {
            let (id, size) = read_header(&mut data).ok()??;
            let (element, rest) = data.split_at_checked(usize::try_from(size?).ok()?)?;
            data = rest;
            Some((id, element))
        })
    }

    fn find_number(data: &[u8], wanted: u32) -> Option<u64> {
        let (_, number) = elements(data).find(|(id, _)| *id == wanted)?;
        (number.len() <= 8).then(|| number.iter().fold(0, |value, byte| value << 8 | u64::from(*byte)))
    }

    fn read_float(data: &[u8]) -> Option<f64> {
        match data.len() {
            4 => Some(f32::from_be_bytes(data.try_into().ok()?).into()),
            8 => Some(f64::from_be_bytes(data.try_into().ok()?)),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use tempfile::tempdir;

    use super::*;
    use crate::playback::test_videos::create_video;

    /// The index of the container must contain the same times as the packets that ffmpeg reads.
    #[tokio::test]
    async fn reads_the_same_keyframes_as_ffprobe() {
        let folder = tempdir().unwrap();
        for name in ["video.mkv", "video.mp4"] {
            let file = folder.path().join(name);
            create_video(&file, &["-c:v", "libx264", "-g", "36", "-bf", "3", "-c:a", "aac"]).await;

            let index = read_index(&file, 0).unwrap();
            let scanned = scan(Path::new("ffprobe"), &file, 0).await.unwrap();

            assert_eq!(index.keyframes.len(), 14, "{name}");
            for (keyframe, scanned) in index.keyframes.iter().zip(&scanned.keyframes) {
                assert!((keyframe - scanned).abs() <= 1, "{name}: {keyframe} is not {scanned}");
            }
            assert!((index.duration - 20 * TICKS_PER_SECOND).abs() < TICKS_PER_SECOND / 5, "{name}: {}", index.duration);
        }
    }

    #[tokio::test]
    async fn scans_files_without_an_index() {
        let folder = tempdir().unwrap();
        let file = folder.path().join("video.ts");
        create_video(&file, &["-c:v", "libx264", "-g", "48", "-c:a", "aac"]).await;

        assert!(read_index(&file, 0).is_err());
        let index = read(Path::new("ffprobe"), &file, 0).await.unwrap();

        assert_eq!(index.keyframes.len(), 10);
        assert!(index.origin > 0);
        assert!((index.duration - 20 * TICKS_PER_SECOND).abs() < TICKS_PER_SECOND / 5);
    }

    #[test]
    fn rejects_incomplete_indexes() {
        let seconds = |seconds: &[i64]| seconds.iter().map(|second| second * TICKS_PER_SECOND).collect::<Vec<_>>();

        assert!(KeyframeIndex::new(seconds(&[0, 20, 40]), 60 * TICKS_PER_SECOND).is_ok());
        assert!(KeyframeIndex::new(seconds(&[0, 20]), 60 * TICKS_PER_SECOND).is_err());
        assert!(KeyframeIndex::new(vec![], TICKS_PER_SECOND).is_err());
        assert!(KeyframeIndex::new(vec![0], 0).is_err());
    }
}
