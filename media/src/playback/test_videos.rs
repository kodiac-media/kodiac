use std::path::Path;

use tokio::process::Command;

/// Creates a video of 20 seconds with 24 frames per second.
pub async fn create_video(path: &Path, options: &[&str]) {
    let status = Command::new("ffmpeg")
        .args(["-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=24:duration=20"])
        .args(["-f", "lavfi", "-i", "aevalsrc=0.3*sin(2*PI*(200+20*t)*t):sample_rate=48000:duration=20"])
        .args(options)
        .arg(path)
        .status()
        .await
        .unwrap();
    assert!(status.success());
}
