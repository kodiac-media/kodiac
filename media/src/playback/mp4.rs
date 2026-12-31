//! Reads the fragmented MP4 that ffmpeg writes to a pipe and writes the samples as segments for HLS.

use anyhow::{Context, bail, ensure};
use bytes::{Buf, Bytes, BytesMut};
use tokio::io::{AsyncRead, AsyncReadExt};

/// Larger boxes can only come from a broken stream.
const MAX_BOX_SIZE: u64 = 1 << 30;
const SYNC_SAMPLE: u32 = 0x0200_0000;
const NON_SYNC_SAMPLE: u32 = 0x0101_0000;
const NON_SYNC_FLAG: u32 = 0x0001_0000;

/// Iterates over the boxes in `data`. Stops at the first damaged one.
pub fn boxes(mut data: &[u8]) -> impl Iterator<Item = ([u8; 4], &[u8])> {
    std::iter::from_fn(move || {
        let (header, _) = data.split_at_checked(8)?;
        let kind = header[4..].try_into().ok()?;
        let size = u64::from(u32::from_be_bytes(header[..4].try_into().ok()?));
        let (header_size, size) = match size {
            0 => (8, data.len()),
            1 => (16, usize::try_from(u64::from_be_bytes(data.get(8..16)?.try_into().ok()?)).ok()?),
            _ => (8, usize::try_from(size).ok()?),
        };
        let body = data.get(header_size..size)?;
        data = &data[size..];
        Some((kind, body))
    })
}

pub fn find<'a>(data: &'a [u8], path: &[&[u8; 4]]) -> Option<&'a [u8]> {
    path.iter().try_fold(data, |data, wanted| boxes(data).find(|(kind, _)| kind == *wanted).map(|(_, body)| body))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Track {
    pub id: u32,
    pub timescale: u32,
}

#[derive(Clone, Copy, Debug)]
pub struct Tracks {
    pub video: Track,
    pub audio: Option<Track>,
}

#[derive(Clone, Debug)]
pub struct Sample {
    pub track_id: u32,
    pub pts: i64,
    pub duration: u32,
    pub is_keyframe: bool,
    pub data: Bytes,
}

/// Reads one box after another and returns it with its header.
pub async fn read_box(reader: &mut (impl AsyncRead + Unpin)) -> anyhow::Result<Option<([u8; 4], Bytes)>> {
    let mut header = [0; 8];
    if reader.read(&mut header[..1]).await? == 0 {
        return Ok(None);
    }
    reader.read_exact(&mut header[1..]).await?;
    let kind = header[4..].try_into()?;
    let mut buffer = BytesMut::from(header.as_slice());
    let mut size = u64::from(u32::from_be_bytes(header[..4].try_into()?));
    if size == 1 {
        let mut large_size = [0; 8];
        reader.read_exact(&mut large_size).await?;
        buffer.extend_from_slice(&large_size);
        size = u64::from_be_bytes(large_size);
    }
    ensure!((buffer.len() as u64..=MAX_BOX_SIZE).contains(&size), "Unexpected size of a box");

    let rest = size - buffer.len() as u64;
    buffer.reserve(usize::try_from(rest)?);
    let mut body = reader.take(rest);
    while body.read_buf(&mut buffer).await? > 0 {}
    ensure!(buffer.len() as u64 == size, "The stream ended within a box");
    Ok(Some((kind, buffer.freeze())))
}

/// Reads the tracks from a `moov` box with its header.
pub fn read_tracks(moov: &[u8]) -> anyhow::Result<Tracks> {
    let moov = find(moov, &[b"moov"]).context("No `moov` box")?;
    let (mut video, mut audio) = (None, None);
    for (_, trak) in boxes(moov).filter(|(kind, _)| kind == b"trak") {
        let id = read_versioned(find(trak, &[b"tkhd"]).context("No `tkhd` box")?, 12, 20)?;
        let timescale = read_versioned(find(trak, &[b"mdia", b"mdhd"]).context("No `mdhd` box")?, 12, 20)?;
        ensure!(timescale > 0, "Invalid time scale");
        let track = Track { id, timescale };
        match find(trak, &[b"mdia", b"hdlr"]).and_then(|hdlr| hdlr.get(8..12)) {
            Some(b"vide") => video = Some(track),
            Some(b"soun") => audio = Some(track),
            _ => {}
        }
    }
    Ok(Tracks { video: video.context("No video track")?, audio })
}

/// The position of a field depends on the version in the first byte of the box.
pub fn read_versioned(data: &[u8], position_v0: usize, position_v1: usize) -> anyhow::Result<u32> {
    let position = if data.first() == Some(&1) { position_v1 } else { position_v0 };
    let mut field = data.get(position..).context("The box is too short")?;
    Ok(field.try_get_u32()?)
}

/// Reads the samples of a `moof` box and the `mdat` box behind it, both with their headers.
pub fn read_samples(moof: &[u8], mdat: &Bytes) -> anyhow::Result<Vec<Sample>> {
    let moof_size = i64::try_from(moof.len())?;
    let mut samples = Vec::new();
    for (_, traf) in boxes(find(moof, &[b"moof"]).context("No `moof` box")?).filter(|(kind, _)| kind == b"traf") {
        let defaults = Defaults::read(find(traf, &[b"tfhd"]).context("No `tfhd` box")?)?;

        let mut tfdt = find(traf, &[b"tfdt"]).context("No `tfdt` box")?;
        let version = tfdt.try_get_u32()? >> 24;
        // Streams with reordered frames start below zero, which ffmpeg writes as a wrapped number
        let mut dts = if version == 1 { tfdt.try_get_i64()? } else { i64::from(tfdt.try_get_u32()?) };

        for (_, mut trun) in boxes(traf).filter(|(kind, _)| kind == b"trun") {
            let flags = trun.try_get_u32()? & 0x00FF_FFFF;
            let count = trun.try_get_u32()?;
            ensure!(flags & 0x1 != 0, "No data offset");
            let mut position = usize::try_from(i64::from(trun.try_get_i32()?) - moof_size)?;
            let first_flags = if flags & 0x4 != 0 { Some(trun.try_get_u32()?) } else { None };

            for index in 0..count {
                let duration = if flags & 0x100 != 0 { trun.try_get_u32()? } else { defaults.duration };
                let size = if flags & 0x200 != 0 { trun.try_get_u32()? } else { defaults.size } as usize;
                let sample_flags = if flags & 0x400 != 0 { trun.try_get_u32()? } else { defaults.flags };
                let sample_flags = first_flags.filter(|_| index == 0).unwrap_or(sample_flags);
                let offset = if flags & 0x800 != 0 { trun.try_get_i32()? } else { 0 };
                let end = position.checked_add(size).filter(|end| *end <= mdat.len()).context("A sample is outside of its fragment")?;

                samples.push(Sample {
                    track_id: defaults.track_id,
                    pts: dts + i64::from(offset),
                    duration,
                    is_keyframe: sample_flags & NON_SYNC_FLAG == 0,
                    data: mdat.slice(position..end),
                });
                position = end;
                dts += i64::from(duration);
            }
        }
    }
    Ok(samples)
}

struct Defaults {
    track_id: u32,
    duration: u32,
    size: u32,
    flags: u32,
}

impl Defaults {
    fn read(mut tfhd: &[u8]) -> anyhow::Result<Self> {
        let flags = tfhd.try_get_u32()?;
        let track_id = tfhd.try_get_u32()?;
        if flags & 0x1 != 0 {
            bail!("Absolute offsets are not supported");
        }
        let mut field = |flag| if flags & flag != 0 { tfhd.try_get_u32() } else { Ok(0) };
        field(0x2)?;
        Ok(Self { track_id, duration: field(0x8)?, size: field(0x10)?, flags: field(0x20)? })
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct OutputSample {
    pub duration: u32,
    pub composition_offset: i32,
    pub is_keyframe: bool,
    pub data: Bytes,
}

#[derive(Debug, PartialEq, Eq)]
pub struct OutputTrack {
    pub id: u32,
    pub decode_time: u64,
    pub samples: Vec<OutputSample>,
}

/// Returns everything in front of the sample data. The data of all samples has to follow in the same order.
pub fn segment_header(sequence_number: u32, tracks: &[OutputTrack]) -> anyhow::Result<Vec<u8>> {
    let mut header = Vec::new();
    let data_offset_positions = write_moof(&mut header, sequence_number, tracks)?;

    let mut data_offset = header.len() + 8;
    for (track, position) in tracks.iter().zip(data_offset_positions) {
        header[position..position + 4].copy_from_slice(&u32::try_from(data_offset)?.to_be_bytes());
        data_offset += track.samples.iter().map(|sample| sample.data.len()).sum::<usize>();
    }
    let mdat_size = data_offset - header.len();
    header.extend(u32::try_from(mdat_size)?.to_be_bytes());
    header.extend(b"mdat");
    Ok(header)
}

fn write_moof(buffer: &mut Vec<u8>, sequence_number: u32, tracks: &[OutputTrack]) -> anyhow::Result<Vec<usize>> {
    let mut data_offset_positions = Vec::new();
    write_box(buffer, *b"moof", |buffer| {
        write_box(buffer, *b"mfhd", |buffer| {
            buffer.extend([0; 4]);
            buffer.extend(sequence_number.to_be_bytes());
            Ok(())
        })?;
        for track in tracks {
            write_box(buffer, *b"traf", |buffer| {
                write_box(buffer, *b"tfhd", |buffer| {
                    // The offsets are relative to the `moof` box
                    buffer.extend(0x0002_0000_u32.to_be_bytes());
                    buffer.extend(track.id.to_be_bytes());
                    Ok(())
                })?;
                write_box(buffer, *b"tfdt", |buffer| {
                    buffer.extend(0x0100_0000_u32.to_be_bytes());
                    buffer.extend(track.decode_time.to_be_bytes());
                    Ok(())
                })?;
                write_box(buffer, *b"trun", |buffer| {
                    // Version 1 with data offset, duration, size, flags and composition offset
                    buffer.extend(0x0100_0F01_u32.to_be_bytes());
                    buffer.extend(u32::try_from(track.samples.len())?.to_be_bytes());
                    data_offset_positions.push(buffer.len());
                    buffer.extend([0; 4]);
                    for sample in &track.samples {
                        buffer.extend(sample.duration.to_be_bytes());
                        buffer.extend(u32::try_from(sample.data.len())?.to_be_bytes());
                        buffer.extend(if sample.is_keyframe { SYNC_SAMPLE } else { NON_SYNC_SAMPLE }.to_be_bytes());
                        buffer.extend(sample.composition_offset.to_be_bytes());
                    }
                    Ok(())
                })
            })?;
        }
        Ok(())
    })?;
    Ok(data_offset_positions)
}

fn write_box(buffer: &mut Vec<u8>, kind: [u8; 4], write: impl FnOnce(&mut Vec<u8>) -> anyhow::Result<()>) -> anyhow::Result<()> {
    let start = buffer.len();
    buffer.extend([0; 4]);
    buffer.extend(kind);
    write(buffer)?;
    let size = u32::try_from(buffer.len() - start)?;
    buffer[start..start + 4].copy_from_slice(&size.to_be_bytes());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reads_what_it_writes() {
        let track = |id, decode_time, data: &'static [&'static [u8]]| OutputTrack {
            id,
            decode_time,
            samples: data
                .iter()
                .enumerate()
                .map(|(index, data)| OutputSample {
                    duration: 10,
                    composition_offset: if index == 1 { -10 } else { 0 },
                    is_keyframe: index == 0,
                    data: Bytes::from_static(data),
                })
                .collect(),
        };
        let tracks = [track(1, 1000, &[b"key", b"frame", b""]), track(2, 70, &[b"audio"])];
        let mut segment = segment_header(5, &tracks).unwrap();
        segment.extend(b"keyframeaudio");

        let mut reader = segment.as_slice();
        let (kind, moof) = read_box(&mut reader).await.unwrap().unwrap();
        assert_eq!(&kind, b"moof");
        let (kind, mdat) = read_box(&mut reader).await.unwrap().unwrap();
        assert_eq!(&kind, b"mdat");
        assert!(read_box(&mut reader).await.unwrap().is_none());

        let samples: Vec<_> = read_samples(&moof, &mdat)
            .unwrap()
            .into_iter()
            .map(|sample| (sample.track_id, sample.pts, sample.is_keyframe, sample.data))
            .collect();
        assert_eq!(
            samples,
            [
                (1, 1000, true, Bytes::from_static(b"key")),
                (1, 1000, false, Bytes::from_static(b"frame")),
                (1, 1020, false, Bytes::new()),
                (2, 70, true, Bytes::from_static(b"audio")),
            ]
        );
    }

    #[tokio::test]
    async fn rejects_damaged_boxes() {
        assert!(read_box(&mut [0, 0, 0, 20, b'm', b'd', b'a', b't', 1].as_slice()).await.is_err());
        assert!(read_box(&mut [0, 0, 0, 2, b'm', b'd', b'a', b't'].as_slice()).await.is_err());
        assert_eq!(boxes(&[0, 0, 0, 3, b'm', b'd', b'a', b't']).count(), 0);
        assert_eq!(boxes(&[0, 0, 0, 90, b'm', b'd', b'a', b't']).count(), 0);
    }
}
