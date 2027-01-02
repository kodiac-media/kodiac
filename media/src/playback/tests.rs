//! Plays short generated videos through the public endpoints.

use std::{
    path::{Path, PathBuf},
    process::Stdio,
    sync::Arc,
    time::Duration,
};

use axum::{
    Router,
    body::Body,
    http::{HeaderMap, Method, Request, StatusCode, header},
};
use bytes::Bytes;
use http_body_util::BodyExt;
use tempfile::{TempDir, tempdir};
use tokio::process::Command;
use tower::ServiceExt;

use crate::gpu::{Device, Devices, Gpu};
use crate::playback::{
    mp4,
    routes::{self, Playback},
    session::{Sessions, Settings},
    test_videos::create_video,
    token::{AudioMode, AudioSelection, CPU_DEVICE, ConversionQuality, HlsSelection, PlaybackClaims, TokenKey, VideoConversion, now},
};

const SERVICE_TOKEN: &str = "test-token-with-enough-characters";
const H264: [&str; 8] = ["-c:v", "libx264", "-preset", "ultrafast", "-g", "48", "-bf", "2"];

/// The test videos are 20 seconds long and have a keyframe every 2 seconds.
const ALL_SEGMENTS: [usize; 10] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

struct Server {
    media: TempDir,
    cache: TempDir,
    router: Router,
    sessions: Arc<Sessions>,
}

impl Server {
    fn new() -> Self {
        Self::with_limits(4, u64::MAX)
    }

    fn with_limits(max_processes: usize, max_cache_size: u64) -> Self {
        Self::with_device(max_processes, max_cache_size, Device::Cpu)
    }

    fn with_device(max_processes: usize, max_cache_size: u64, device: Device) -> Self {
        Self::with_ffmpeg("ffmpeg".into(), max_processes, max_cache_size, Devices::new(Vec::new(), device))
    }

    fn with_ffmpeg(ffmpeg_path: PathBuf, max_processes: usize, max_cache_size: u64, devices: Devices) -> Self {
        let (media, cache) = (tempdir().unwrap(), tempdir().unwrap());
        let sessions = Sessions::new(Settings {
            ffmpeg_path,
            ffprobe_path: "ffprobe".into(),
            cache_path: cache.path().into(),
            max_cache_size,
            max_processes,
            devices,
        })
        .unwrap();
        let playback = Playback::new(SERVICE_TOKEN, media.path().into(), sessions.clone()).unwrap();
        Self { media, cache, router: routes::router(Arc::new(playback)), sessions }
    }

    async fn add_video(&self, name: &str, options: &[&str]) {
        create_video(&self.media.path().join(name), &[&H264, options].concat()).await;
    }

    async fn send(&self, method: Method, path: &str, range: Option<&str>) -> (StatusCode, HeaderMap, Bytes) {
        let mut request = Request::builder().method(method).uri(format!("/media/{path}"));
        if let Some(range) = range {
            request = request.header(header::RANGE, range);
        }
        let response = self.router.clone().oneshot(request.body(Body::empty()).unwrap()).await.unwrap();
        let (parts, body) = response.into_parts();
        (parts.status, parts.headers, body.collect().await.unwrap().to_bytes())
    }

    async fn get(&self, path: &str) -> Bytes {
        let (status, _, body) = self.send(Method::GET, path, None).await;
        assert_eq!(status, StatusCode::OK, "{path}");
        body
    }

    async fn status(&self, method: Method, path: &str) -> StatusCode {
        self.send(method, path, None).await.0
    }

    /// Loads the segments in the given order and returns them in the order of the video.
    async fn load(&self, token: &str, order: &[usize]) -> (Bytes, Vec<Bytes>) {
        let init = self.get(&format!("{token}/init.mp4")).await;
        let mut segments = vec![Bytes::new(); order.iter().max().unwrap() + 1];
        for segment in order {
            segments[*segment] = self.get(&format!("{token}/{segment}.m4s")).await;
        }
        (init, segments)
    }

    /// Counts the ffmpeg processes that read files of this server.
    fn process_count(&self) -> usize {
        let folder = self.media.path().to_str().unwrap();
        let processes = std::fs::read_dir("/proc").unwrap().filter_map(Result::ok);
        processes
            .filter_map(|process| std::fs::read(process.path().join("cmdline")).ok())
            .filter(|command| String::from_utf8_lossy(command).contains(folder))
            .count()
    }

    async fn wait_until_no_process_is_left(&self) {
        for _ in 0..100 {
            if self.process_count() == 0 {
                return;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        panic!("ffmpeg is still running");
    }
}

fn seal(session: &str, path: &str, expires_at: u64, hls: Option<HlsSelection>) -> String {
    let claims = PlaybackClaims { session: session.into(), expires_at, path: path.into(), hls };
    TokenKey::derive(SERVICE_TOKEN).unwrap().seal(&claims)
}

fn direct_token(path: &str) -> String {
    seal("direct", path, now() + 60, None)
}

fn hls_token(session: &str, path: &str, video_codec: &str, audio: Option<(u32, AudioMode)>) -> String {
    let audio = audio.map(|(index, mode)| AudioSelection { index, mode });
    seal(session, path, now() + 60, Some(HlsSelection { video_index: 0, video_codec: video_codec.into(), video_conversion: None, audio }))
}

async fn run(program: &str, arguments: &[&str], input: Option<&[u8]>) -> Vec<u8> {
    use tokio::io::AsyncWriteExt;

    let mut process = Command::new(program)
        .args(arguments)
        .stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let stdin = process.stdin.take();
    let input = input.map(<[u8]>::to_vec);
    tokio::spawn(async move {
        if let (Some(mut stdin), Some(input)) = (stdin, input) {
            stdin.write_all(&input).await.ok();
        }
    });
    let output = process.wait_with_output().await.unwrap();
    // Any message means that the stream is damaged
    assert_eq!(String::from_utf8_lossy(&output.stderr), "");
    assert!(output.status.success());
    output.stdout
}

/// Returns the sorted presentation times of the packets in a file in milliseconds.
async fn packet_times(file: &Path, stream: &str) -> Vec<f64> {
    let arguments = ["-v", "error", "-select_streams", stream, "-show_entries", "packet=pts_time", "-of", "csv=p=0"];
    let output = String::from_utf8(run("ffprobe", &[&arguments, [file.to_str().unwrap()].as_slice()].concat(), None).await).unwrap();
    let times = output.lines().filter_map(|line| line.trim_matches(',').parse::<f64>().ok());
    // The first audio packet only prepares the decoder. It is in front of the start of the video.
    let mut times: Vec<_> = times.filter(|time| *time >= 0.0).map(|time| time * 1000.0).collect();
    times.sort_by(f64::total_cmp);
    times
}

/// Returns the sorted presentation times of the video and the audio in segments in milliseconds.
fn segment_times(init: &Bytes, segments: &[Bytes]) -> (Vec<f64>, Vec<f64>) {
    let tracks = mp4::read_tracks(&init[init.windows(4).position(|kind| kind == b"moov").unwrap() - 4..]).unwrap();
    let audio = tracks.audio.unwrap();
    let mut times = (Vec::new(), Vec::new());
    for segment in segments {
        let moof_size = u32::from_be_bytes(segment[..4].try_into().unwrap()) as usize;
        for sample in mp4::read_samples(&segment[..moof_size], &segment.slice(moof_size..)).unwrap() {
            #[expect(clippy::cast_precision_loss, reason = "The times are small")]
            let milliseconds = |timescale: u32| sample.pts as f64 * 1000.0 / f64::from(timescale);
            if sample.track_id == audio.id {
                times.1.push(milliseconds(audio.timescale));
            } else {
                times.0.push(milliseconds(tracks.video.timescale));
            }
        }
    }
    times.0.sort_by(f64::total_cmp);
    assert!(times.1.is_sorted());
    times
}

async fn decode_audio(data: &[u8]) -> Vec<f32> {
    let output = run("ffmpeg", &["-v", "error", "-i", "pipe:0", "-map", "0:a", "-f", "f32le", "-"], Some(data)).await;
    output.as_chunks::<4>().0.iter().map(|sample| f32::from_le_bytes(*sample)).collect()
}

async fn describe(data: &[u8]) -> String {
    let entries = "stream=codec_name,codec_tag_string,channels";
    String::from_utf8(run("ffprobe", &["-v", "error", "-show_entries", entries, "-of", "csv=p=0", "pipe:0"], Some(data)).await).unwrap()
}

fn join(init: &Bytes, segments: &[Bytes]) -> Vec<u8> {
    [std::slice::from_ref(init), segments].concat().concat()
}

fn assert_close(actual: &[f64], expected: &[f64], tolerance: f64) {
    assert_eq!(actual.len(), expected.len());
    for (actual, expected) in actual.iter().zip(expected) {
        assert!((actual - expected).abs() <= tolerance, "{actual} is not {expected}");
    }
}

#[tokio::test]
async fn plays_mp4_directly() {
    let server = Server::new();
    server.add_video("video.mp4", &["-c:a", "aac"]).await;
    let content = std::fs::read(server.media.path().join("video.mp4")).unwrap();
    let path = format!("{}/file", direct_token("video.mp4"));

    let (status, headers, body) = server.send(Method::GET, &path, None).await;
    assert_eq!((status, body.as_ref()), (StatusCode::OK, content.as_slice()));
    assert_eq!(headers[header::ACCEPT_RANGES], "bytes");
    assert_eq!(headers[header::CONTENT_TYPE], "video/mp4");
    assert_eq!(headers[header::CACHE_CONTROL], "private, max-age=3600");

    let (status, headers, body) = server.send(Method::GET, &path, Some("bytes=1000-1999")).await;
    assert_eq!((status, body.as_ref()), (StatusCode::PARTIAL_CONTENT, &content[1000..2000]));
    assert_eq!(headers[header::CONTENT_RANGE], format!("bytes 1000-1999/{}", content.len()));

    let (status, _, body) = server.send(Method::GET, &path, Some("bytes=-10")).await;
    assert_eq!((status, body.as_ref()), (StatusCode::PARTIAL_CONTENT, &content[content.len() - 10..]));
}

#[tokio::test]
async fn rejects_invalid_ranges() {
    let server = Server::new();
    std::fs::write(server.media.path().join("video.mp4"), [0; 100]).unwrap();
    let path = format!("{}/file", direct_token("video.mp4"));

    for range in ["bytes=100-", "bytes=500-600", "bytes=20-10", "bytes=a-b"] {
        let (status, headers, body) = server.send(Method::GET, &path, Some(range)).await;
        assert_eq!((status, body.len()), (StatusCode::RANGE_NOT_SATISFIABLE, 0), "{range}");
        assert_eq!(headers[header::CONTENT_RANGE], "bytes */100");
    }
}

#[tokio::test]
async fn needs_a_valid_token() {
    let server = Server::new();
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    let hls = Some(HlsSelection { video_index: 0, video_codec: "h264".into(), video_conversion: None, audio: None });
    let expired = seal("expired", "video.mkv", now() - 1, None);
    let expired_hls = seal("expired-hls", "video.mkv", now() - 1, hls);
    let mut forged = direct_token("video.mkv");
    forged.replace_range(30..31, if &forged[30..31] == "A" { "B" } else { "A" });

    for path in [format!("{expired}/file"), format!("{forged}/file"), "missing/file".into()] {
        assert_eq!(server.status(Method::GET, &path).await, StatusCode::UNAUTHORIZED);
    }
    for file in ["index.m3u8", "init.mp4", "0.m4s"] {
        assert_eq!(server.status(Method::GET, &format!("{expired_hls}/{file}")).await, StatusCode::UNAUTHORIZED);
    }
    assert_eq!(server.process_count(), 0);
}

#[tokio::test]
async fn extends_a_session_with_a_new_token() {
    let server = Server::new();
    for file in ["video.mp4", "other.mp4"] {
        std::fs::write(server.media.path().join(file), "video").unwrap();
    }
    let old = format!("{}/file", seal("session", "video.mp4", now() - 1, None));
    let other_file = format!("{}/file", seal("session", "other.mp4", now() - 1, None));
    let new = seal("session", "video.mp4", now() + 60, None);

    assert_eq!(server.status(Method::POST, &old.replace("/file", "/renew")).await, StatusCode::UNAUTHORIZED);
    assert_eq!(server.status(Method::GET, &old).await, StatusCode::UNAUTHORIZED);
    assert_eq!(server.status(Method::POST, &format!("{new}/renew")).await, StatusCode::NO_CONTENT);
    assert_eq!(server.status(Method::GET, &old).await, StatusCode::OK);
    assert_eq!(server.status(Method::GET, &other_file).await, StatusCode::UNAUTHORIZED);

    assert_eq!(server.status(Method::POST, &format!("{new}/stop")).await, StatusCode::NO_CONTENT);
    assert_eq!(server.status(Method::GET, &format!("{new}/file")).await, StatusCode::UNAUTHORIZED);
}

#[cfg(unix)]
#[tokio::test]
async fn never_leaves_the_media_folder() {
    let server = Server::new();
    let outside = tempdir().unwrap();
    std::fs::write(outside.path().join("secret.mp4"), "secret").unwrap();
    std::os::unix::fs::symlink(outside.path().join("secret.mp4"), server.media.path().join("link.mp4")).unwrap();
    std::fs::create_dir(server.media.path().join("folder")).unwrap();

    for path in ["link.mp4", "../secret.mp4", "/etc/passwd", "folder", "missing.mp4"] {
        assert_eq!(server.status(Method::GET, &format!("{}/file", direct_token(path))).await, StatusCode::NOT_FOUND, "{path}");
    }
}

#[tokio::test]
async fn remuxes_mkv_without_changes() {
    let server = Server::new();
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    let source = server.media.path().join("video.mkv");
    let token = hls_token("remux", "video.mkv", "h264", Some((1, AudioMode::Copy)));

    let playlist = String::from_utf8(server.get(&format!("{token}/index.m3u8")).await.to_vec()).unwrap();
    assert_eq!(playlist.matches("#EXTINF:2.00000,").count(), 9);
    assert!(playlist.contains("9.m4s\n#EXT-X-ENDLIST"));

    let (init, segments) = server.load(&token, &ALL_SEGMENTS).await;
    let video = join(&init, &segments);
    assert_eq!(describe(&video).await, "h264,avc1\naac,mp4a,1\n");
    let (video_times, audio_times) = segment_times(&init, &segments);
    assert_close(&video_times, &packet_times(&source, "v").await, 0.01);
    assert_close(&audio_times, &packet_times(&source, "a").await, 1.0);

    // After jumps, the same segments have to come out, no matter which process creates them
    let token = hls_token("jumps", "video.mkv", "h264", Some((1, AudioMode::Copy)));
    let (_, segments) = server.load(&token, &[6, 2, 9, 0, 4, 7, 3, 8, 1, 5]).await;
    decode_audio(&join(&init, &segments)).await;
    let after_jumps = segment_times(&init, &segments);
    assert_close(&after_jumps.0, &video_times, 0.01);
    assert_close(&after_jumps.1, &audio_times, 1.0);
}

#[tokio::test]
async fn starts_each_segment_at_its_position_in_the_playlist() {
    let server = Server::new();
    server.add_video("video.mkv", &["-c:a", "ac3", "-ac", "6"]).await;
    let token = hls_token("positions", "video.mkv", "h264", Some((1, AudioMode::Stereo)));

    let (init, segments) = server.load(&token, &[4, 0, 8]).await;
    for (index, start) in [(0, 0.0), (4, 8_000.0), (8, 16_000.0)] {
        let (video, audio) = segment_times(&init, &segments[index..=index]);
        assert!((video[0] - start).abs() < 0.01, "The video of segment {index} starts at {}", video[0]);
        // The audio starts with the first complete frame
        assert!((start..start + 22.0).contains(&audio[0]), "The audio of segment {index} starts at {}", audio[0]);
    }
}

#[tokio::test]
async fn converts_audio_without_gaps() {
    let server = Server::new();
    server.add_video("video.mkv", &["-c:a", "ac3", "-ac", "6"]).await;

    let token = hls_token("sequential", "video.mkv", "h264", Some((1, AudioMode::Stereo)));
    let (init, segments) = server.load(&token, &ALL_SEGMENTS).await;
    let sequential = join(&init, &segments);
    assert_eq!(describe(&sequential).await, "h264,avc1\naac,mp4a,2\n");
    let (_, times) = segment_times(&init, &segments);
    assert!(times.windows(2).all(|pair| (pair[1] - pair[0] - 1024.0 / 48.0).abs() < 0.01));

    // Every segment comes from another process
    let token = hls_token("jumps", "video.mkv", "h264", Some((1, AudioMode::Stereo)));
    let (_, segments) = server.load(&token, &[9, 8, 7, 6, 5, 4, 3, 2, 1, 0]).await;
    let jumps = join(&init, &segments);
    assert_close(&segment_times(&init, &segments).1, &times, 0.01);

    let (sequential, jumps) = (decode_audio(&sequential).await, decode_audio(&jumps).await);
    assert_eq!(sequential.len(), jumps.len());
    assert!(sequential.iter().any(|sample| sample.abs() > 0.05));
    let difference = sequential.iter().zip(&jumps).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max);
    assert!(difference < 0.02, "The audio differs by {difference}");
}

#[tokio::test]
async fn fills_long_gaps_in_the_audio() {
    let server = Server::new();
    // From 0.5 to 13 seconds and at the end
    let gaps = r"noise=drop=between(pts*tb\,0.5\,13)+gt(pts*tb\,16)";
    server.add_video("complete.mkv", &["-c:a", "ac3"]).await;
    let [complete, video] = ["complete.mkv", "video.mkv"].map(|name| server.media.path().join(name).to_str().unwrap().to_owned());
    run("ffmpeg", &["-v", "error", "-i", &complete, "-map", "0", "-c", "copy", "-bsf:a", gaps, &video], None).await;

    for (mode, channels) in [(AudioMode::Stereo, 2), (AudioMode::Surround, 6)] {
        for order in [ALL_SEGMENTS, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]] {
            let token = hls_token(&format!("{mode:?}{}", order[0]), "video.mkv", "h264", Some((1, mode)));
            let (init, segments) = server.load(&token, &order).await;

            let (_, times) = segment_times(&init, &segments);
            assert!(times.windows(2).all(|pair| (pair[1] - pair[0] - 1024.0 / 48.0).abs() < 0.01), "{mode:?} {order:?}");
            assert!(times[0] < 25.0 && *times.last().unwrap() > 19_950.0, "{mode:?} {order:?}");

            let samples = decode_audio(&join(&init, &segments)).await;
            let is_audible =
                |second: usize| samples[second * 48_000 * channels..][..24_000 * channels].iter().any(|sample| sample.abs() > 0.05);
            assert_eq!([0, 2, 10, 14, 18].map(is_audible), [true, false, false, true, false], "{mode:?} {order:?}");
        }
    }
}

#[tokio::test]
async fn keeps_surround_sound() {
    let server = Server::new();
    server.add_video("video.mkv", &["-c:a", "ac3", "-ac", "6"]).await;
    let token = hls_token("surround", "video.mkv", "h264", Some((1, AudioMode::Surround)));

    let (init, segments) = server.load(&token, &[0]).await;

    assert_eq!(describe(&join(&init, &segments)).await, "h264,avc1\naac,mp4a,6\n");
}

#[tokio::test]
async fn keeps_dialogue_audible_in_stereo() {
    let server = Server::new();
    // Same volume for the center channel in the first half and for the left channel in the second half
    let filter = "[1:a]asplit=2[c][l];[c]volume=enable='gte(t,10)':volume=0[center];[l]volume=enable='lt(t,10)':volume=0[left];\
                  anullsrc=r=48000:cl=mono:d=20,asplit=4[a][b][d][e];[left][a][center][b][d][e]join=inputs=6:channel_layout=5.1:\
                  map=0.0-FL|1.0-FR|2.0-FC|3.0-LFE|4.0-BL|5.0-BR[mix]";
    server.add_video("video.mkv", &["-filter_complex", filter, "-map", "0:v", "-map", "[mix]", "-c:a", "ac3", "-b:a", "640k"]).await;
    let token = hls_token("dialogue", "video.mkv", "h264", Some((1, AudioMode::Stereo)));

    let (init, segments) = server.load(&token, &ALL_SEGMENTS).await;
    let samples = decode_audio(&join(&init, &segments)).await;

    let peak = |seconds: std::ops::Range<usize>| {
        samples[seconds.start * 96_000..seconds.end * 96_000].iter().fold(0.0_f32, |peak, sample| peak.max(sample.abs()))
    };
    let (center, left) = (peak(2..8), peak(12..18));
    assert!(center > left, "center {center}, left {left}");
}

#[tokio::test]
async fn selects_one_of_several_audio_tracks() {
    let server = Server::new();
    let filter = "[1:a]asplit=2[loud][b];[b]volume=0[silent]";
    let options = ["-filter_complex", filter, "-map", "0:v", "-map", "[loud]", "-map", "[silent]", "-c:a", "aac"];
    server.add_video("video.mkv", &options).await;

    for (stream, is_audible) in [(1, true), (2, false)] {
        for mode in [AudioMode::Copy, AudioMode::Stereo] {
            let token = hls_token(&format!("{stream}-{mode:?}"), "video.mkv", "h264", Some((stream, mode)));
            let (init, segments) = server.load(&token, &[0]).await;
            let samples = decode_audio(&join(&init, &segments)).await;
            assert_eq!(samples.iter().any(|sample| sample.abs() > 0.05), is_audible, "{stream} {mode:?}");
        }
    }
}

#[tokio::test]
async fn marks_hevc_for_safari() {
    let server = Server::new();
    let options = ["-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "log-level=none:keyint=48", "-c:a", "aac"];
    create_video(&server.media.path().join("video.mkv"), &options).await;
    let token = hls_token("hevc", "video.mkv", "hevc", Some((1, AudioMode::Copy)));

    let (init, segments) = server.load(&token, &[1, 0]).await;

    assert_eq!(describe(&join(&init, &segments)).await, "hevc,hvc1\naac,mp4a,1\n");
}

#[tokio::test]
async fn plays_recordings_without_index() {
    let server = Server::new();
    server.add_video("video.ts", &["-c:a", "ac3"]).await;
    let token = hls_token("recording", "video.ts", "h264", Some((1, AudioMode::Stereo)));

    let (init, segments) = server.load(&token, &[6, 0, 1, 2, 3, 4, 5, 7, 8, 9]).await;

    decode_audio(&join(&init, &segments)).await;
    let (video_times, audio_times) = segment_times(&init, &segments);
    assert_eq!(video_times.len(), 480);
    assert!(video_times[0].abs() < 0.1 && audio_times[0] < 25.0);
    assert!(audio_times.windows(2).all(|pair| (pair[1] - pair[0] - 1024.0 / 48.0).abs() < 0.01));
}

#[tokio::test]
async fn reports_missing_segments_and_broken_files() {
    let server = Server::new();
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    std::fs::write(server.media.path().join("broken.mkv"), "no video").unwrap();
    let token = hls_token("missing", "video.mkv", "h264", Some((1, AudioMode::Copy)));

    for name in ["10.m4s", "-1.m4s", "0.mp4", "file"] {
        assert_eq!(server.status(Method::GET, &format!("{token}/{name}")).await, StatusCode::NOT_FOUND, "{name}");
    }
    let broken = hls_token("broken", "broken.mkv", "h264", None);
    assert_eq!(server.status(Method::GET, &format!("{broken}/index.m3u8")).await, StatusCode::INTERNAL_SERVER_ERROR);
    let wrong_stream = hls_token("wrong-stream", "video.mkv", "h264", Some((7, AudioMode::Copy)));
    assert_eq!(server.status(Method::GET, &format!("{wrong_stream}/0.m4s")).await, StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn stops_processes_and_limits_their_number() {
    // The small cache keeps ffmpeg waiting, so that it does not finish on its own
    let server = Server::with_limits(1, 400_000);
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    let audio = Some((1, AudioMode::Copy));
    let (first, second) = (hls_token("first", "video.mkv", "h264", audio), hls_token("second", "video.mkv", "h264", audio));

    server.get(&format!("{first}/0.m4s")).await;
    assert_eq!(server.process_count(), 1);
    server.get(&format!("{first}/4.m4s")).await;
    server.get(&format!("{first}/1.m4s")).await;
    assert_eq!(server.process_count(), 1);
    assert_eq!(server.status(Method::GET, &format!("{second}/0.m4s")).await, StatusCode::SERVICE_UNAVAILABLE);

    assert_eq!(server.status(Method::POST, &format!("{first}/stop")).await, StatusCode::NO_CONTENT);
    server.wait_until_no_process_is_left().await;
    assert_eq!(server.status(Method::GET, &format!("{first}/0.m4s")).await, StatusCode::UNAUTHORIZED);
    assert!(!server.cache.path().join("kodiac-streams/first").exists());

    server.get(&format!("{second}/0.m4s")).await;
    server.sessions.clean_up(Duration::ZERO, Duration::MAX).await;
    server.wait_until_no_process_is_left().await;
    // Playback continues after a pause
    server.get(&format!("{second}/1.m4s")).await;
    server.sessions.clean_up(Duration::ZERO, Duration::ZERO).await;
    server.wait_until_no_process_is_left().await;
    assert_eq!(std::fs::read_dir(server.cache.path().join("kodiac-streams")).unwrap().count(), 0);
}

#[tokio::test]
async fn limits_the_size_of_the_cache() {
    let server = Server::with_limits(1, 500_000);
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    let token = hls_token("cache", "video.mkv", "h264", Some((1, AudioMode::Copy)));

    let (_, segments) = server.load(&token, &ALL_SEGMENTS).await;
    let size: usize = std::fs::read_dir(server.cache.path().join("kodiac-streams/cache"))
        .unwrap()
        .map(|file| usize::try_from(file.unwrap().metadata().unwrap().len()).unwrap())
        .sum();
    let total: usize = segments.iter().map(Bytes::len).sum();
    assert!(total > 800_000, "{total}");
    // A new segment is written before old ones are deleted. The init segment does not count.
    let tolerance = segments.iter().map(Bytes::len).max().unwrap() + 10_000;
    assert!(size <= 500_000 + tolerance, "{size}");

    // Deleted segments are created again
    assert_eq!(server.get(&format!("{token}/0.m4s")).await, segments[0]);
}

#[tokio::test]
async fn delivers_subtitles_in_parts() {
    let server = Server::new();
    let srt = server.media.path().join("subtitles.srt");
    std::fs::write(&srt, "1\n00:00:03,000 --> 00:00:06,000\n<i>First</i>\n\n2\n00:00:12,000 --> 00:00:13,500\nSecond\n").unwrap();
    let srt = srt.to_str().unwrap();
    let first = "00:03.000 --> 00:06.000\n<i>First</i>";
    let second = "00:12.000 --> 00:13.500\nSecond";

    for (name, codec) in [("srt.mkv", "srt"), ("ass.mkv", "ass"), ("text.mp4", "mov_text")] {
        let options = [&["-i", srt, "-map", "0", "-map", "2", "-c:s", codec], H264.as_slice()].concat();
        create_video(&server.media.path().join(name), &options).await;
        let token = direct_token(name);
        // ffmpeg leaves out the hours
        let load = async |range: &str| {
            let vtt = server.get(&format!("{token}/subtitles/1?{range}")).await;
            String::from_utf8(vtt.to_vec()).unwrap().replace("00:00:", "00:")
        };

        let all = load("from=0&to=20000").await;
        assert!(all.contains(first) && all.contains(second), "{name}: {all}");
        // Still visible at the start of this part
        let start = load("from=5000&to=10000").await;
        assert!(start.contains(first) && !start.contains(second), "{name}: {start}");
        let end = load("from=10000&to=20000").await;
        assert!(end.contains(second), "{name}: {end}");
    }

    let token = direct_token("srt.mkv");
    for range in ["from=5&to=1", "from=0&to=9999999"] {
        assert_eq!(server.status(Method::GET, &format!("{token}/subtitles/1?{range}")).await, StatusCode::NOT_FOUND);
    }
}

#[test]
fn deletes_only_its_own_files_after_a_crash() {
    let cache = tempdir().unwrap();
    std::fs::create_dir_all(cache.path().join("kodiac-streams/old")).unwrap();
    std::fs::write(cache.path().join("kodiac-streams/old/0.m4s"), "video").unwrap();
    std::fs::write(cache.path().join("other.txt"), "other").unwrap();

    crate::playback::cache::Cache::open(Path::new(cache.path())).unwrap();

    assert_eq!(std::fs::read_dir(cache.path().join("kodiac-streams")).unwrap().count(), 0);
    assert!(cache.path().join("other.txt").exists());
}

/// GPUs are only tested where there are some.
async fn devices() -> Vec<Device> {
    let devices = Devices::detect(Path::new("ffmpeg")).await;
    std::iter::once(Device::Cpu).chain(devices.all().cloned()).collect()
}

fn conversion_token(session: &str, path: &str, max_height: u32, audio: Option<(u32, AudioMode)>) -> String {
    let conversion = VideoConversion { max_height, quality: ConversionQuality::Balanced, device: None, max_conversions: Some(1) };
    custom_conversion_token(session, path, conversion, audio)
}

fn custom_conversion_token(session: &str, path: &str, conversion: VideoConversion, audio: Option<(u32, AudioMode)>) -> String {
    let audio = audio.map(|(index, mode)| AudioSelection { index, mode });
    let video_conversion = Some(conversion);
    seal(session, path, now() + 60, Some(HlsSelection { video_index: 0, video_codec: "hevc".into(), video_conversion, audio }))
}

const PICTURE_SIZE: usize = 32 * 18;

/// Returns a small gray version of every picture.
async fn decode_pictures(data: &[u8]) -> Vec<Vec<u8>> {
    let options = ["-v", "error", "-i", "pipe:0", "-map", "0:v", "-fps_mode", "passthrough", "-vf", "scale=32:18:flags=area,format=gray"];
    let output = run("ffmpeg", &[options.as_slice(), &["-f", "rawvideo", "-"]].concat(), Some(data)).await;
    output.chunks(PICTURE_SIZE).map(<[u8]>::to_vec).collect()
}

fn assert_same_pictures(actual: &[Vec<u8>], expected: &[Vec<u8>]) {
    assert_eq!(actual.len(), expected.len());
    for (index, (actual, expected)) in actual.iter().zip(expected).enumerate() {
        let difference: u32 = actual.iter().zip(expected).map(|(a, b)| u32::from(a.abs_diff(*b))).sum();
        assert!(difference < 2 * u32::try_from(PICTURE_SIZE).unwrap(), "Picture {index} differs by {difference}");
    }
}

async fn describe_video(data: &[u8]) -> String {
    let arguments = ["-v", "error", "-select_streams", "v", "-show_entries", "stream=codec_name,profile,width,height,pix_fmt"];
    String::from_utf8(run("ffprobe", &[arguments.as_slice(), &["-of", "csv=p=0", "pipe:0"]].concat(), Some(data)).await).unwrap()
}

#[tokio::test]
async fn converts_video_with_the_same_segments_after_jumps() {
    for device in devices().await {
        let server = Server::with_device(4, u64::MAX, device);
        let hevc = ["-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "log-level=none:keyint=100", "-pix_fmt", "yuv420p10le"];
        // The keyframes of the original don't match the segments
        let options = [hevc.as_slice(), &["-r", "24000/1001", "-c:a", "ac3"]].concat();
        create_video(&server.media.path().join("video.mkv"), &options).await;
        let source = std::fs::read(server.media.path().join("video.mkv")).unwrap();

        let token = conversion_token("sequential", "video.mkv", 1080, Some((1, AudioMode::Stereo)));
        let playlist = String::from_utf8(server.get(&format!("{token}/index.m3u8")).await.to_vec()).unwrap();
        assert_eq!(playlist.matches("#EXTINF:2.00200,").count(), 10);
        let (init, segments) = server.load(&token, &ALL_SEGMENTS).await;
        let sequential = join(&init, &segments);
        assert_eq!(describe_video(&sequential).await, "h264,High,320,180,yuv420p\n");
        let times = segment_times(&init, &segments);
        assert!(times.0.windows(2).all(|pair| (pair[1] - pair[0] - 1001.0 / 24.0).abs() < 0.02));
        let pictures = decode_pictures(&sequential).await;
        assert_same_pictures(&pictures, &decode_pictures(&source).await);

        let token = conversion_token("jumps", "video.mkv", 1080, Some((1, AudioMode::Stereo)));
        let (_, segments) = server.load(&token, &[6, 2, 9, 0, 4, 7, 3, 8, 1, 5]).await;
        let after_jumps = segment_times(&init, &segments);
        assert_close(&after_jumps.0, &times.0, 0.02);
        assert_close(&after_jumps.1, &times.1, 0.02);
        for (index, segment) in segments.iter().enumerate() {
            let start = segment_times(&init, std::slice::from_ref(segment)).0[0];
            #[expect(clippy::cast_precision_loss, reason = "The number is small")]
            let expected = index as f64 * 2002.0;
            assert!((start - expected).abs() < 0.02, "Segment {index} starts at {start}");
        }
        assert_same_pictures(&decode_pictures(&join(&init, &segments)).await, &pictures);
    }
}

#[tokio::test]
async fn converts_video_with_variable_frame_rate() {
    for device in devices().await {
        let server = Server::with_device(4, u64::MAX, device);
        // Leaves out pictures between 5 and 12 seconds
        let options = ["-vf", "select='not(between(t,5,12))+not(mod(n,6))'", "-fps_mode", "vfr", "-c:v", "libx264", "-c:a", "aac"];
        create_video(&server.media.path().join("video.mkv"), &options).await;

        for (name, order) in [("sequential", ALL_SEGMENTS), ("jumps", [9, 8, 7, 6, 5, 4, 3, 2, 1, 0])] {
            let token = conversion_token(name, "video.mkv", 1080, Some((1, AudioMode::Copy)));
            let (init, segments) = server.load(&token, &order).await;

            decode_audio(&join(&init, &segments)).await;
            let (video_times, _) = segment_times(&init, &segments);
            let distance = video_times[1] - video_times[0];
            assert!(video_times[0].abs() < 0.02 && *video_times.last().unwrap() > 19_900.0, "{name}");
            assert!(video_times.windows(2).all(|pair| (pair[1] - pair[0] - distance).abs() < 0.03), "{name}");
        }
    }
}

#[tokio::test]
async fn converts_recordings() {
    for device in devices().await {
        let server = Server::with_device(4, u64::MAX, device);
        server.add_video("video.ts", &["-c:a", "ac3"]).await;
        let token = conversion_token("recording", "video.ts", 1080, Some((1, AudioMode::Stereo)));

        let (init, segments) = server.load(&token, &[6, 0, 1, 2, 3, 4, 5, 7, 8, 9]).await;

        let pictures = decode_pictures(&join(&init, &segments)).await;
        assert!((479..=481).contains(&pictures.len()), "{}", pictures.len());
        let (video_times, audio_times) = segment_times(&init, &segments);
        assert!(video_times[0].abs() < 0.1 && audio_times[0] < 25.0);
    }
}

#[tokio::test]
async fn converts_interlaced_video() {
    for device in devices().await {
        let server = Server::with_device(4, u64::MAX, device);
        let options = ["-vf", "setfield=tff", "-flags", "+ildct+ilme", "-c:v", "libx264", "-x264-params", "tff=1", "-c:a", "aac"];
        let path = server.media.path().join("video.mkv");
        create_video(&path, &options).await;
        let probe =
            ["-v", "error", "-select_streams", "v", "-show_entries", "stream=field_order", "-of", "csv=p=0", path.to_str().unwrap()];
        assert!(String::from_utf8(run("ffprobe", &probe, None).await).unwrap().starts_with('t'));

        let token = conversion_token("interlaced", "video.mkv", 1080, None);
        let (init, segments) = server.load(&token, &[5, 0, 1, 2, 3, 4, 6, 7, 8, 9]).await;

        // The filter for AMD and Intel drops the last picture
        let count = decode_pictures(&join(&init, &segments)).await.len();
        assert!((479..=480).contains(&count), "{count}");
    }
}

#[tokio::test]
async fn scales_large_videos_down() {
    for device in devices().await {
        let server = Server::with_device(4, u64::MAX, device);
        for (name, size, max_height, expected) in [
            ("wide.mkv", "1920:800", 480, [852, 356]),
            ("small.mkv", "320:180", 480, [320, 180]),
            ("portrait.mkv", "720:1280", 480, [480, 852]),
            ("odd.mkv", "321:181", 480, [320, 180]),
        ] {
            let scale = format!("scale={size},format=yuv444p");
            let options = ["-vf", &scale, "-c:v", "libx264", "-preset", "ultrafast", "-t", "3", "-c:a", "aac"];
            create_video(&server.media.path().join(name), &options).await;
            let token = conversion_token(name, name, max_height, None);
            let (init, segments) = server.load(&token, &[0]).await;
            let description = describe_video(&join(&init, &segments)).await;
            // The filters of the GPUs round differently
            let [width, height] = expected;
            let sizes = [(width, height), (width, height - 2), (width - 2, height)];
            let is_expected = sizes.iter().any(|(width, height)| description == format!("h264,High,{width},{height},yuv420p\n"));
            assert!(is_expected, "{name}: {description}");
        }
    }
}

#[tokio::test]
async fn reports_statistics() {
    let server = Server::new();
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    let statistics =
        async |token: &str| -> serde_json::Value { serde_json::from_slice(&server.get(&format!("{token}/statistics")).await).unwrap() };

    let copied = hls_token("copied", "video.mkv", "h264", None);
    assert_eq!(server.status(Method::GET, &format!("{copied}/statistics")).await, StatusCode::NOT_FOUND);
    let (_, segments) = server.load(&copied, &ALL_SEGMENTS).await;
    let result = statistics(&copied).await;
    assert!(result["videoEncoder"].is_null() && result["speed"].as_f64().unwrap() > 1.0, "{result}");
    #[expect(clippy::cast_precision_loss, reason = "The size is small")]
    let bit_rate = segments.iter().map(Bytes::len).sum::<usize>() as f64 * 8.0 / 20.0;
    assert!((result["bitRate"].as_f64().unwrap() / bit_rate - 1.0).abs() < 0.01, "{result}");

    assert!(result["sentBytes"].as_u64().unwrap() > segments.iter().map(Bytes::len).sum::<usize>() as u64, "{result}");

    let converted = conversion_token("converted", "video.mkv", 480, None);
    server.get(&format!("{converted}/0.m4s")).await;
    assert_eq!(statistics(&converted).await["videoEncoder"], "cpu");
    assert_eq!(server.status(Method::GET, &format!("{}/statistics", direct_token("video.mkv"))).await, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn limits_the_number_of_conversions() {
    // The small cache keeps ffmpeg waiting, so that it does not finish on its own
    let server = Server::with_limits(3, 100_000);
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    let [first, second] = ["first", "second"].map(|session| conversion_token(session, "video.mkv", 1080, None));
    let copied = hls_token("copied", "video.mkv", "h264", None);

    server.get(&format!("{first}/0.m4s")).await;
    assert_eq!(server.status(Method::GET, &format!("{second}/0.m4s")).await, StatusCode::SERVICE_UNAVAILABLE);
    // Copied videos need almost no computing power
    server.get(&format!("{copied}/0.m4s")).await;

    // A higher limit applies to the next playback, a lower one does not stop those that run
    let conversion = |max_conversions| VideoConversion {
        max_height: 1080,
        quality: ConversionQuality::Balanced,
        device: None,
        max_conversions: Some(max_conversions),
    };
    let higher = custom_conversion_token("higher", "video.mkv", conversion(2), None);
    assert_eq!(server.status(Method::POST, &format!("{copied}/stop")).await, StatusCode::NO_CONTENT);
    server.get(&format!("{higher}/0.m4s")).await;
    // Another playback may take the place of a client that requests nothing for a while, such as on a slow computer
    server.get(&format!("{first}/init.mp4")).await;
    assert_eq!(server.status(Method::GET, &format!("{second}/0.m4s")).await, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(server.status(Method::POST, &format!("{higher}/stop")).await, StatusCode::NO_CONTENT);
    server.get(&format!("{first}/init.mp4")).await;
    assert_eq!(server.status(Method::GET, &format!("{second}/0.m4s")).await, StatusCode::SERVICE_UNAVAILABLE);

    assert_eq!(server.status(Method::POST, &format!("{first}/stop")).await, StatusCode::NO_CONTENT);
    server.get(&format!("{second}/0.m4s")).await;
}

#[tokio::test]
async fn takes_the_place_of_an_idle_conversion_only_within_the_limit() {
    let server = Server::with_limits(3, 100_000);
    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    let token = |session, max_conversions| {
        let conversion = VideoConversion {
            max_height: 1080,
            quality: ConversionQuality::Balanced,
            device: None,
            max_conversions: Some(max_conversions),
        };
        custom_conversion_token(session, "video.mkv", conversion, None)
    };
    let active = token("active", 2);
    server.get(&format!("{active}/0.m4s")).await;
    server.get(&format!("{}/0.m4s", token("idle", 2))).await;
    tokio::time::sleep(Duration::from_secs(13)).await;
    server.get(&format!("{active}/init.mp4")).await;

    let lower_limit = token("lower-limit", 1);
    assert_eq!(server.status(Method::GET, &format!("{lower_limit}/0.m4s")).await, StatusCode::SERVICE_UNAVAILABLE);
    server.get(&format!("{}/0.m4s", token("same-limit", 2))).await;
}

#[cfg(unix)]
fn nvidia_devices() -> Devices {
    let gpus = ["GPU-1", "GPU-2"].map(|id| (Gpu { id: id.into(), name: id.into() }, Device::Nvidia { id: Some(id.into()) }));
    Devices::new(gpus.into(), Device::Nvidia { id: None })
}

/// Creates a replacement for ffmpeg that runs `gpu_script` instead of using the GPU. It records the output of the CPU.
#[cfg(unix)]
fn create_fake_ffmpeg(folder: &Path, gpu_script: &str) -> PathBuf {
    use std::os::unix::fs::PermissionsExt;

    let path = folder.join("ffmpeg");
    let recording = folder.join("recording.mp4");
    let script = format!(
        "#!/bin/bash\nrecording='{}'\ncase \"$*\" in\n*h264_nvenc*)\n{gpu_script}\n;;\n*) ffmpeg \"$@\" | tee \"$recording\" ;;\nesac\n",
        recording.display()
    );
    std::fs::write(&path, script).unwrap();
    std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
    path
}

#[cfg(unix)]
#[tokio::test]
async fn continues_with_the_cpu_if_the_gpu_does_not_start() {
    for (name, script) in [("error", "echo 'OpenEncodeSessionEx failed' >&2; exit 1"), ("hang", "exec sleep 60")] {
        let tools = tempdir().unwrap();
        let server = Server::with_ffmpeg(create_fake_ffmpeg(tools.path(), script), 4, u64::MAX, nvidia_devices());
        server.add_video("video.mkv", &["-c:a", "aac"]).await;
        let token = conversion_token(name, "video.mkv", 1080, Some((1, AudioMode::Copy)));

        let (init, segments) = server.load(&token, &[4, 5, 0, 1, 2, 3, 6, 7, 8, 9]).await;

        assert_eq!(decode_pictures(&join(&init, &segments)).await.len(), 480, "{name}");
    }
}

#[cfg(unix)]
#[tokio::test]
async fn uses_the_selected_device() {
    let tools = tempdir().unwrap();
    let used_gpus = tools.path().join("gpus.txt");
    let script = format!("echo \"$CUDA_VISIBLE_DEVICES\" >> '{}'; exit 1", used_gpus.display());
    let server = Server::with_ffmpeg(create_fake_ffmpeg(tools.path(), &script), 4, u64::MAX, nvidia_devices());

    server.add_video("video.mkv", &["-c:a", "aac"]).await;
    for (name, device) in [("cpu", CPU_DEVICE), ("first", "GPU-1"), ("again", "GPU-1"), ("second", "GPU-2")] {
        let conversion =
            VideoConversion { max_height: 720, quality: ConversionQuality::High, device: Some(device.into()), max_conversions: None };
        server.get(&format!("{}/0.m4s", custom_conversion_token(name, "video.mkv", conversion, None))).await;
    }

    // A GPU that has failed is avoided for this file, but another one can still be selected
    assert_eq!(std::fs::read_to_string(used_gpus).unwrap(), "GPU-1\nGPU-2\n");
}

#[cfg(unix)]
#[tokio::test]
async fn starts_the_playback_again_if_the_gpu_fails_later() {
    let tools = tempdir().unwrap();
    let script = "[ -f \"$recording\" ] && head -c $(($(stat -c %s \"$recording\") / 2)) \"$recording\"; exit 1";
    let server = Server::with_ffmpeg(create_fake_ffmpeg(tools.path(), script), 4, u64::MAX, nvidia_devices());
    for name in ["first.mkv", "second.mkv"] {
        server.add_video(name, &["-c:a", "aac"]).await;
    }
    let audio = Some((1, AudioMode::Copy));
    server.load(&conversion_token("recording", "first.mkv", 1080, audio), &ALL_SEGMENTS).await;

    let token = conversion_token("gpu", "second.mkv", 1080, audio);
    server.get(&format!("{token}/init.mp4")).await;
    server.get(&format!("{token}/0.m4s")).await;
    assert_eq!(server.status(Method::GET, &format!("{token}/9.m4s")).await, StatusCode::UNAUTHORIZED);
    assert_eq!(server.status(Method::GET, &format!("{token}/index.m3u8?start=18")).await, StatusCode::UNAUTHORIZED);

    let token = conversion_token("cpu", "second.mkv", 1080, audio);
    let (init, segments) = server.load(&token, &[9, 0, 1, 2, 3, 4, 5, 6, 7, 8]).await;
    assert_eq!(decode_pictures(&join(&init, &segments)).await.len(), 480);
}
