//! Delivers text subtitles as `WebVTT`, in parts of a few minutes.
//!
//! Subtitles are spread over the whole file, and ffmpeg reads everything in between, which takes minutes for a large
//! movie. In MKV files, Kodiac therefore finds them itself and skips the video.

use std::{
    fmt::Write,
    fs::File,
    io::{BufReader, Read, Seek, SeekFrom},
    path::Path,
    process::Stdio,
    time::Duration,
};

use anyhow::{Context, bail, ensure};
use flate2::read::ZlibDecoder;
use tokio::{process::Command, time::timeout};

use crate::playback::matroska::{self, Index};

const FFMPEG_TIMEOUT: Duration = Duration::from_mins(2);
/// Subtitles that start earlier than this before the requested part are left out, even if they are still visible.
const LOOK_BACK_MS: u64 = 10_000;
/// Files may contain subtitles a little later than the video of the same time.
const LOOK_AHEAD_MS: u64 = 2_000;
const DEFAULT_DURATION_MS: u64 = 5_000;
/// Protects against damaged files
const MAX_CUE_SIZE: u64 = 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
struct Cue {
    start_ms: u64,
    end_ms: u64,
    text: String,
    is_at_top: bool,
}

/// Returns all subtitles that are visible between the two times.
pub async fn read(ffmpeg_path: &Path, file: &Path, index: u32, from_ms: u64, to_ms: u64) -> anyhow::Result<String> {
    let path = file.to_owned();
    match tokio::task::spawn_blocking(move || read_matroska(&path, index, from_ms, to_ms)).await? {
        Ok(cues) => Ok(write_vtt(&cues)),
        Err(reason) => {
            tracing::debug!(reason = format!("{reason:#}"), "Reading subtitles with ffmpeg");
            timeout(FFMPEG_TIMEOUT, convert(ffmpeg_path, file, index, from_ms, to_ms)).await.context("Reading the subtitles timed out")?
        }
    }
}

async fn convert(ffmpeg_path: &Path, file: &Path, index: u32, from_ms: u64, to_ms: u64) -> anyhow::Result<String> {
    let start = from_ms.saturating_sub(LOOK_BACK_MS);
    let output = Command::new(ffmpeg_path)
        .args(["-hide_banner", "-loglevel", "error", "-nostdin", "-protocol_whitelist", "file,pipe", "-copyts"])
        .args(["-ss", &format!("{start}ms"), "-i"])
        .arg(file)
        .args(["-map", &format!("0:{index}"), "-to", &format!("{to_ms}ms"), "-c:s", "webvtt", "-f", "webvtt", "pipe:1"])
        .stdin(Stdio::null())
        .kill_on_drop(true)
        .output()
        .await
        .context("Cannot run ffmpeg")?;
    ensure!(output.status.success(), "ffmpeg failed: {}", String::from_utf8_lossy(&output.stderr).trim());
    Ok(String::from_utf8(output.stdout)?)
}

fn write_vtt(cues: &[Cue]) -> String {
    let mut vtt = String::from("WEBVTT\n");
    for Cue { start_ms, end_ms, text, is_at_top } in cues {
        let settings = if *is_at_top { " line:0" } else { "" };
        write!(vtt, "\n{} --> {}{settings}\n{text}\n", format_time(*start_ms), format_time(*end_ms)).ok();
    }
    vtt
}

fn format_time(ms: u64) -> String {
    format!("{:02}:{:02}:{:02}.{:03}", ms / 3_600_000, ms / 60_000 % 60, ms / 1000 % 60, ms % 1000)
}

#[derive(Clone, Copy)]
enum Format {
    SubRip,
    Ass,
    WebVtt,
}

impl Format {
    fn new(codec_id: &[u8]) -> Option<Self> {
        match codec_id {
            b"S_TEXT/UTF8" | b"S_TEXT/ASCII" => Some(Self::SubRip),
            b"S_TEXT/ASS" | b"S_TEXT/SSA" | b"S_ASS" | b"S_SSA" => Some(Self::Ass),
            b"S_TEXT/WEBVTT" => Some(Self::WebVtt),
            _ => None,
        }
    }
}

enum Compression {
    None,
    Zlib,
    /// The start of every block is the same and is stored only once.
    Header(Vec<u8>),
}

impl Compression {
    fn of(track: &[u8]) -> anyhow::Result<Self> {
        let Some(encodings) = matroska::find(track, matroska::CONTENT_ENCODINGS) else { return Ok(Self::None) };
        let encoding = matroska::find(encodings, matroska::CONTENT_ENCODING).context("Unexpected encoding")?;
        let compression = matroska::find(encoding, matroska::CONTENT_COMPRESSION).context("The track is encrypted")?;
        match matroska::find_number(compression, matroska::CONTENT_COMPRESSION_ALGORITHM).unwrap_or(0) {
            0 => Ok(Self::Zlib),
            3 => Ok(Self::Header(matroska::find(compression, matroska::CONTENT_COMPRESSION_SETTINGS).unwrap_or_default().to_vec())),
            algorithm => bail!("Unknown compression {algorithm}"),
        }
    }

    fn decompress(&self, data: &[u8]) -> anyhow::Result<Vec<u8>> {
        match self {
            Self::None => Ok(data.to_vec()),
            Self::Header(header) => Ok([header, data].concat()),
            Self::Zlib => {
                let mut decompressed = Vec::new();
                ZlibDecoder::new(data).take(MAX_CUE_SIZE).read_to_end(&mut decompressed)?;
                Ok(decompressed)
            }
        }
    }
}

struct Block {
    /// In units of the file, like the duration
    time: u64,
    duration: Option<u64>,
    data: Vec<u8>,
}

fn read_matroska(path: &Path, index: u32, from_ms: u64, to_ms: u64) -> anyhow::Result<Vec<Cue>> {
    let mut file = BufReader::new(File::open(path)?);
    let mut start = [0; 4];
    file.read_exact(&mut start)?;
    file.rewind()?;
    ensure!(start == [0x1A, 0x45, 0xDF, 0xA3], "Not an MKV file");

    let file_index = Index::read(&mut file)?;
    let track = file_index.track(index)?;
    let format = matroska::find(track, matroska::CODEC_ID).and_then(Format::new).context("The track contains no text")?;
    let compression = Compression::of(track)?;
    let track_number = matroska::find_number(track, matroska::TRACK_NUMBER).context("No track number")?;
    let scale = file_index.timestamp_scale();
    ensure!(scale > 0, "Invalid time scale");
    let to_ms_of_file = |time: u64| time.saturating_mul(scale) / 1_000_000;

    let first_ms = from_ms.saturating_sub(LOOK_BACK_MS);
    let clusters = || file_index.cues().filter_map(|(time, cue)| Some((time, matroska::find_number(cue, matroska::CUE_CLUSTER_POSITION)?)));
    let position = clusters()
        .filter(|(time, _)| to_ms_of_file(*time) <= first_ms)
        .map(|(_, position)| position)
        .max()
        .or_else(|| clusters().map(|(_, position)| position).min())
        .context("The index is empty")?;
    file.seek(SeekFrom::Start(file_index.segment_start + position))?;
    let blocks = read_blocks(&mut file, track_number, |time| to_ms_of_file(time) >= to_ms + LOOK_AHEAD_MS)?;

    let mut cues = Vec::new();
    for (index, block) in blocks.iter().enumerate() {
        let start_ms = to_ms_of_file(block.time);
        let end_ms = block.duration.map_or_else(
            || {
                let next = blocks.get(index + 1).map_or(u64::MAX, |next| to_ms_of_file(next.time));
                next.min(start_ms + DEFAULT_DURATION_MS)
            },
            |duration| to_ms_of_file(block.time.saturating_add(duration)),
        );
        if start_ms >= to_ms || end_ms <= from_ms || end_ms <= start_ms {
            continue;
        }
        let data = compression.decompress(&block.data)?;
        let text = String::from_utf8_lossy(&data);
        let (text, is_at_top) = match format {
            Format::SubRip => convert_text(&text, false),
            // ReadOrder, Layer, Style, Name, MarginL, MarginR, MarginV, Effect, Text
            Format::Ass => convert_text(text.splitn(9, ',').nth(8).unwrap_or_default(), true),
            Format::WebVtt => (remove_empty_lines(&text), false),
        };
        let cue = Cue { start_ms, end_ms, text, is_at_top };
        // Styled subtitles often repeat a text to draw its outline
        if !cue.text.is_empty() && !cues.contains(&cue) {
            cues.push(cue);
        }
    }
    Ok(cues)
}

/// Reads the blocks of one track until the start of a cluster is late enough.
fn read_blocks(file: &mut BufReader<File>, track_number: u64, is_end: impl Fn(u64) -> bool) -> anyhow::Result<Vec<Block>> {
    let mut blocks = Vec::<Block>::new();
    let mut cluster_time = 0;
    let mut is_group_of_track = false;
    while let Some((id, size)) = matroska::read_header(file)? {
        // The elements inside follow directly
        if id == matroska::CLUSTER || id == matroska::BLOCK_GROUP {
            is_group_of_track = false;
            continue;
        }
        let size = size.context("The size of an element is missing")?;
        match id {
            matroska::CLUSTER_TIMESTAMP => {
                cluster_time = matroska::read_number(&matroska::read_limited(file, size)?).context("Invalid time")?;
                if is_end(cluster_time) {
                    break;
                }
            }
            matroska::BLOCK | matroska::SIMPLE_BLOCK => {
                let start = file.stream_position()?;
                let (number, _) = matroska::read_variable(file, true)?.context("The file is incomplete")?;
                let header_size = file.stream_position()? - start;
                let rest = size.checked_sub(header_size).context("Invalid block")?;
                if number != track_number {
                    file.seek_relative(i64::try_from(rest)?)?;
                    continue;
                }
                ensure!(rest <= MAX_CUE_SIZE, "The block is too large for a text");
                let content = matroska::read_limited(file, rest)?;
                let [high, low, _flags, data @ ..] = content.as_slice() else { bail!("Invalid block") };
                let time = cluster_time.saturating_add_signed(i16::from_be_bytes([*high, *low]).into());
                blocks.push(Block { time, duration: None, data: data.to_vec() });
                is_group_of_track = id == matroska::BLOCK;
            }
            matroska::BLOCK_DURATION => {
                let duration = matroska::read_number(&matroska::read_limited(file, size)?);
                if let Some(block) = blocks.last_mut().filter(|_| is_group_of_track) {
                    block.duration = duration;
                }
            }
            _ => file.seek_relative(i64::try_from(size)?)?,
        }
    }
    Ok(blocks)
}

/// Converts the text of an SRT or ASS subtitle for `WebVTT`. Keeps only italic, bold and underlined text. Also returns
/// whether the text belongs to the top of the video.
fn convert_text(text: &str, is_ass: bool) -> (String, bool) {
    let mut converted = String::new();
    let mut open_tags = Vec::new();
    let mut is_at_top = false;
    let mut is_drawing = false;
    let mut rest = text;
    while let Some(character) = rest.chars().next() {
        if character == '{'
            && let Some((overrides, after)) = rest[1..].split_once('}')
            && (is_ass || overrides.starts_with('\\'))
        {
            for tag in overrides.split('\\').skip(1).map(str::trim) {
                match tag {
                    "an7" | "an8" | "an9" => is_at_top = true,
                    "i1" => open_tag(&mut converted, &mut open_tags, 'i'),
                    "b1" => open_tag(&mut converted, &mut open_tags, 'b'),
                    "u1" => open_tag(&mut converted, &mut open_tags, 'u'),
                    "i0" => close_tag(&mut converted, &mut open_tags, 'i'),
                    "b0" => close_tag(&mut converted, &mut open_tags, 'b'),
                    "u0" => close_tag(&mut converted, &mut open_tags, 'u'),
                    _ => {
                        if let Some(scale) = tag.strip_prefix('p').and_then(|scale| scale.parse::<u32>().ok()) {
                            is_drawing = scale > 0;
                        }
                    }
                }
            }
            rest = after;
            continue;
        }
        if !is_ass
            && character == '<'
            && let Some((tag, after)) = rest[1..].split_once('>')
            && tag.starts_with(|first: char| first == '/' || first.is_ascii_alphabetic())
        {
            match tag.to_ascii_lowercase().as_str() {
                "i" => open_tag(&mut converted, &mut open_tags, 'i'),
                "b" => open_tag(&mut converted, &mut open_tags, 'b'),
                "u" => open_tag(&mut converted, &mut open_tags, 'u'),
                "/i" => close_tag(&mut converted, &mut open_tags, 'i'),
                "/b" => close_tag(&mut converted, &mut open_tags, 'b'),
                "/u" => close_tag(&mut converted, &mut open_tags, 'u'),
                _ => {}
            }
            rest = after;
            continue;
        }
        if is_ass && let Some(after) = rest.strip_prefix("\\N").or_else(|| rest.strip_prefix("\\n")) {
            converted.push('\n');
            rest = after;
            continue;
        }
        if is_ass && let Some(after) = rest.strip_prefix("\\h") {
            converted.push('\u{A0}');
            rest = after;
            continue;
        }
        if !is_drawing {
            match character {
                '&' => converted.push_str("&amp;"),
                '<' => converted.push_str("&lt;"),
                '>' => converted.push_str("&gt;"),
                '\r' | '\0' => {}
                _ => converted.push(character),
            }
        }
        rest = &rest[character.len_utf8()..];
    }
    while let Some(tag) = open_tags.pop() {
        write!(converted, "</{tag}>").ok();
    }
    (remove_empty_lines(&converted), is_at_top)
}

fn open_tag(text: &mut String, open_tags: &mut Vec<char>, tag: char) {
    if !open_tags.contains(&tag) {
        open_tags.push(tag);
        write!(text, "<{tag}>").ok();
    }
}

/// Tags inside of the closed one are closed as well and opened again.
fn close_tag(text: &mut String, open_tags: &mut Vec<char>, tag: char) {
    let Some(position) = open_tags.iter().position(|open| *open == tag) else { return };
    let inner = open_tags.split_off(position);
    for tag in inner.iter().rev() {
        write!(text, "</{tag}>").ok();
    }
    for tag in &inner[1..] {
        open_tag(text, open_tags, *tag);
    }
}

/// An empty line ends a subtitle in `WebVTT`.
fn remove_empty_lines(text: &str) -> String {
    text.lines().map(str::trim).filter(|line| !line.is_empty()).collect::<Vec<_>>().join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_srt() {
        assert_eq!(
            convert_text("<i>Tom</i> & <font color=\"red\">Jerry</font>\r\n\r\n1 < 2", false),
            ("<i>Tom</i> &amp; Jerry\n1 &lt; 2".into(), false)
        );
        assert_eq!(convert_text("{\\an8}<I>Top", false), ("<i>Top</i>".into(), true));
        assert_eq!(convert_text("{laughs} <3", false), ("{laughs} &lt;3".into(), false));
    }

    #[test]
    fn converts_ass() {
        assert_eq!(convert_text("{\\i1\\b1}a{\\i0}b{\\b0}\\Nc\\hd{comment}", true), ("<i><b>a</b></i><b>b</b>\nc\u{A0}d".into(), false));
        assert_eq!(convert_text("{\\an8\\pos(1,2)\\pbo3}Sign", true), ("Sign".into(), true));
        assert_eq!(convert_text("{\\p1}m 0 0 l 100 0{\\p0}", true), (String::new(), false));
    }

    #[test]
    fn writes_vtt() {
        let cue = Cue { start_ms: 3_723_004, end_ms: 3_724_000, text: "Text".into(), is_at_top: true };

        assert_eq!(write_vtt(&[cue]), "WEBVTT\n\n01:02:03.004 --> 01:02:04.000 line:0\nText\n");
    }

    #[test]
    fn decompresses_blocks() {
        use flate2::{Compression as Level, write::ZlibEncoder};
        use std::io::Write as _;

        let mut encoder = ZlibEncoder::new(Vec::new(), Level::default());
        encoder.write_all(b"Text").unwrap();

        assert_eq!(Compression::Zlib.decompress(&encoder.finish().unwrap()).unwrap(), b"Text");
        assert_eq!(Compression::Header(b"Te".to_vec()).decompress(b"xt").unwrap(), b"Text");
    }
}
