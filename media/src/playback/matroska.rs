//! Reads the structure of MKV and `WebM` files.

use std::io::{self, BufReader, Read, Seek, SeekFrom};

use anyhow::{Context, ensure};

/// Protects against damaged files. The index of a long movie has a few megabytes.
const MAX_INDEX_SIZE: u64 = 256 * 1024 * 1024;

pub const SEGMENT: u32 = 0x1853_8067;
pub const SEEK_HEAD: u32 = 0x114D_9B74;
pub const SEEK: u32 = 0x4DBB;
pub const SEEK_ID: u32 = 0x53AB;
pub const SEEK_POSITION: u32 = 0x53AC;
pub const INFO: u32 = 0x1549_A966;
pub const TIMESTAMP_SCALE: u32 = 0x2A_D7B1;
pub const DURATION: u32 = 0x4489;
pub const TRACKS: u32 = 0x1654_AE6B;
pub const TRACK_ENTRY: u32 = 0xAE;
pub const TRACK_NUMBER: u32 = 0xD7;
pub const TRACK_TYPE: u32 = 0x83;
pub const TRACK_TYPE_VIDEO: u64 = 1;
pub const CUES: u32 = 0x1C53_BB6B;
pub const CUE_POINT: u32 = 0xBB;
pub const CUE_TIME: u32 = 0xB3;
pub const CUE_TRACK_POSITIONS: u32 = 0xB7;
pub const CUE_TRACK: u32 = 0xF7;
pub const CLUSTER: u32 = 0x1F43_B675;
pub const CUE_CLUSTER_POSITION: u32 = 0xF1;
pub const CODEC_ID: u32 = 0x86;
pub const CONTENT_ENCODINGS: u32 = 0x6D80;
pub const CONTENT_ENCODING: u32 = 0x6240;
pub const CONTENT_COMPRESSION: u32 = 0x5034;
pub const CONTENT_COMPRESSION_ALGORITHM: u32 = 0x4254;
pub const CONTENT_COMPRESSION_SETTINGS: u32 = 0x4255;
pub const CLUSTER_TIMESTAMP: u32 = 0xE7;
pub const SIMPLE_BLOCK: u32 = 0xA3;
pub const BLOCK_GROUP: u32 = 0xA0;
pub const BLOCK: u32 = 0xA1;
pub const BLOCK_DURATION: u32 = 0x9B;

const DEFAULT_TIMESTAMP_SCALE: u64 = 1_000_000;

#[derive(Default)]
struct Parts {
    info: Option<Vec<u8>>,
    tracks: Option<Vec<u8>>,
    cues: Option<Vec<u8>>,
    cues_position: Option<u64>,
}

/// Everything but the content of the tracks
pub struct Index {
    /// Positions in the index count from here.
    pub segment_start: u64,
    info: Vec<u8>,
    tracks: Vec<u8>,
    cues: Vec<u8>,
}

impl Index {
    pub fn read<R: Read + Seek>(file: &mut BufReader<R>) -> anyhow::Result<Self> {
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
        Ok(Self {
            segment_start,
            info: parts.info.context("No information about the segment")?,
            tracks: parts.tracks.context("No tracks")?,
            cues: parts.cues.context("The file has no index")?,
        })
    }

    /// Nanoseconds per unit of the timestamps
    pub fn timestamp_scale(&self) -> u64 {
        find_number(&self.info, TIMESTAMP_SCALE).unwrap_or(DEFAULT_TIMESTAMP_SCALE)
    }

    pub fn duration(&self) -> anyhow::Result<f64> {
        find(&self.info, DURATION).and_then(read_float).context("No duration")
    }

    /// `index` is the index of the stream in ffmpeg.
    pub fn track(&self, index: u32) -> anyhow::Result<&[u8]> {
        let mut tracks = elements(&self.tracks).filter(|(id, _)| *id == TRACK_ENTRY);
        Ok(tracks.nth(index as usize).context("No such track")?.1)
    }

    /// Returns the time and the positions of each entry.
    pub fn cues(&self) -> impl Iterator<Item = (u64, &[u8])> {
        elements(&self.cues)
            .filter(|(id, _)| *id == CUE_POINT)
            .flat_map(|(_, point)| {
                elements(point).filter(|(id, _)| *id == CUE_TRACK_POSITIONS).map(move |(_, positions)| (point, positions))
            })
            .filter_map(|(point, positions)| Some((find_number(point, CUE_TIME)?, positions)))
    }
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
pub fn read_header(reader: &mut impl Read) -> anyhow::Result<Option<(u32, Option<u64>)>> {
    let Some((id, _)) = read_variable(reader, false)? else { return Ok(None) };
    let (size, is_unknown) = read_variable(reader, true)?.context("The file is incomplete")?;
    Ok(Some((u32::try_from(id)?, (!is_unknown).then_some(size))))
}

/// Reads a number whose first byte contains its length. Also returns whether all bits are set, which means unknown.
pub fn read_variable(reader: &mut impl Read, remove_marker: bool) -> anyhow::Result<Option<(u64, bool)>> {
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
pub fn elements(mut data: &[u8]) -> impl Iterator<Item = (u32, &[u8])> {
    std::iter::from_fn(move || {
        let (id, size) = read_header(&mut data).ok()??;
        let (element, rest) = data.split_at_checked(usize::try_from(size?).ok()?)?;
        data = rest;
        Some((id, element))
    })
}

pub fn find(data: &[u8], wanted: u32) -> Option<&[u8]> {
    elements(data).find(|(id, _)| *id == wanted).map(|(_, element)| element)
}

pub fn find_number(data: &[u8], wanted: u32) -> Option<u64> {
    find(data, wanted).and_then(read_number)
}

pub fn read_number(number: &[u8]) -> Option<u64> {
    (number.len() <= 8).then(|| number.iter().fold(0, |value, byte| value << 8 | u64::from(*byte)))
}

fn read_float(data: &[u8]) -> Option<f64> {
    match data.len() {
        4 => Some(f32::from_be_bytes(data.try_into().ok()?).into()),
        8 => Some(f64::from_be_bytes(data.try_into().ok()?)),
        _ => None,
    }
}

pub fn read_limited(file: &mut impl Read, size: u64) -> anyhow::Result<Vec<u8>> {
    ensure!(size <= MAX_INDEX_SIZE, "The index is too large");
    let mut data = Vec::new();
    file.take(size).read_to_end(&mut data)?;
    ensure!(data.len() as u64 == size, "The file is incomplete");
    Ok(data)
}
