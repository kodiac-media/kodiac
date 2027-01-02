//! Splits a video into segments. Copied video can only be cut at its keyframes, converted video has one where it is needed.

use std::fmt::Write;

use crate::playback::keyframes::KeyframeIndex;

/// Time base of all timestamps in this module and of the video in the segments
pub const TICKS_PER_SECOND: i64 = 90_000;
/// Short segments start faster, because playback only starts with a complete segment.
const TARGET_DURATION: i64 = 2 * TICKS_PER_SECOND;
const MIN_LAST_DURATION: i64 = TICKS_PER_SECOND / 2;

/// Frames per second as a fraction, for example 24000/1001
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FrameRate {
    pub numerator: i64,
    pub denominator: i64,
}

impl FrameRate {
    /// Returns nothing if the rate is unknown, which ffprobe writes as `0/0`.
    pub fn parse(rate: &str) -> Option<Self> {
        let (numerator, denominator) = rate.split_once('/')?;
        let is_valid = |value: &i64| (1..=i64::from(i32::MAX)).contains(value);
        let [numerator, denominator] = [numerator, denominator].map(|value| value.parse().ok().filter(is_valid));
        Some(Self { numerator: numerator?, denominator: denominator? })
    }

    #[expect(clippy::cast_precision_loss, reason = "Both values are far below 2^52")]
    pub fn per_second(self) -> f64 {
        self.numerator as f64 / self.denominator as f64
    }

    pub fn frames_per_segment(self) -> i64 {
        self.frame_at(TARGET_DURATION).max(1)
    }

    /// Number of the frame that is closest to this time
    fn frame_at(self, ticks: i64) -> i64 {
        divide_rounded(ticks.into(), self.numerator, i128::from(self.denominator) * i128::from(TICKS_PER_SECOND))
    }

    fn time_of(self, frame: i64) -> i64 {
        divide_rounded(i128::from(frame) * i128::from(TICKS_PER_SECOND), self.denominator, self.numerator.into())
    }
}

#[expect(clippy::cast_possible_truncation, reason = "Times and numbers of frames are far below 2^63")]
fn divide_rounded(value: i128, multiplier: i64, divisor: i128) -> i64 {
    (value * i128::from(multiplier) + divisor / 2).div_euclid(divisor) as i64
}

/// The same file always leads to the same plan, no matter where playback starts.
#[derive(Debug, PartialEq, Eq)]
pub struct Plan {
    /// Timestamp in the file that is the start of the playlist
    pub origin: i64,
    /// Start of each segment, relative to the origin
    starts: Vec<i64>,
    duration: i64,
}

impl Plan {
    pub fn new(KeyframeIndex { origin, keyframes, duration }: &KeyframeIndex) -> Self {
        let mut starts = vec![0];
        let mut last = 0;
        for keyframe in keyframes.iter().map(|keyframe| keyframe - origin) {
            if keyframe - last >= TARGET_DURATION && duration - keyframe >= MIN_LAST_DURATION {
                starts.push(keyframe);
                last = keyframe;
            }
        }
        Self { origin: *origin, starts, duration: (*duration).max(last + 1) }
    }

    /// For converted video. All segments have the same number of frames, except for the last one.
    pub fn with_frame_rate(rate: FrameRate, origin: i64, duration: i64) -> Self {
        let first_frame = rate.frame_at(origin);
        let origin = rate.time_of(first_frame);
        let frames = rate.frame_at(duration).max(1);
        let duration = rate.time_of(first_frame + frames) - origin;
        let mut starts = vec![0];
        for frame in (1..).map(|segment| segment * rate.frames_per_segment()).take_while(|frame| *frame < frames) {
            let start = rate.time_of(first_frame + frame) - origin;
            if duration - start >= MIN_LAST_DURATION {
                starts.push(start);
            }
        }
        Self { origin, starts, duration }
    }

    pub fn segment_count(&self) -> usize {
        self.starts.len()
    }

    /// Start of the segment. The end of the video for the segment behind the last one.
    pub fn start(&self, segment: usize) -> i64 {
        self.starts.get(segment).copied().unwrap_or(self.duration)
    }

    pub fn segment_at(&self, ticks: i64) -> usize {
        self.starts.partition_point(|start| *start <= ticks).saturating_sub(1)
    }

    pub fn playlist(&self, start: Option<f64>) -> String {
        let durations = (0..self.segment_count()).map(|segment| self.start(segment + 1) - self.start(segment));
        // No segment may be longer when its duration is rounded to seconds
        let target_duration = (durations.clone().max().unwrap_or(0) + TICKS_PER_SECOND - 1) / TICKS_PER_SECOND;

        let mut playlist = format!(
            "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:{target_duration}\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-INDEPENDENT-SEGMENTS\n"
        );
        if let Some(start) = start {
            writeln!(playlist, "#EXT-X-START:TIME-OFFSET={start:.3},PRECISE=YES").ok();
        }
        playlist.push_str("#EXT-X-MAP:URI=\"init.mp4\"\n");
        for (segment, duration) in durations.enumerate() {
            writeln!(playlist, "#EXTINF:{:.5},\n{segment}.m4s", to_seconds(duration)).ok();
        }
        playlist.push_str("#EXT-X-ENDLIST\n");
        playlist
    }
}

#[expect(clippy::cast_precision_loss, reason = "Timestamps are far below 2^52")]
pub fn to_seconds(ticks: i64) -> f64 {
    ticks as f64 / TICKS_PER_SECOND as f64
}

#[expect(clippy::cast_precision_loss, clippy::cast_possible_truncation, reason = "Timestamps are far below 2^52")]
pub fn from_seconds(seconds: f64) -> i64 {
    (seconds * TICKS_PER_SECOND as f64).round() as i64
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plan(keyframes: &[f64], duration: f64) -> Plan {
        let keyframes = keyframes.iter().copied().map(from_seconds).collect();
        Plan::new(&KeyframeIndex { origin: 0, keyframes, duration: from_seconds(duration) })
    }

    fn starts(plan: &Plan) -> Vec<f64> {
        plan.starts.iter().copied().map(to_seconds).collect()
    }

    #[test]
    fn starts_segments_only_at_keyframes() {
        let plan = plan(&[0.0, 1.5, 3.0, 4.5, 5.0, 20.0, 21.0, 24.0, 28.1], 28.4);

        assert_eq!(starts(&plan), [0.0, 3.0, 5.0, 20.0, 24.0]);
        assert_eq!([0.0, 2.9, 3.0, 23.9, 99.0].map(|time| plan.segment_at(from_seconds(time))), [0, 0, 1, 3, 4]);
        assert_eq!(plan.segment_at(-5), 0);
    }

    #[test]
    fn moves_the_origin_to_zero() {
        let plan = Plan::new(&KeyframeIndex { origin: 900_000, keyframes: vec![900_000, 1_350_000], duration: 900_000 });

        assert_eq!(starts(&plan), [0.0, 5.0]);
    }

    #[test]
    fn writes_a_playlist() {
        let playlist = plan(&[0.0, 5.0], 7.25).playlist(Some(5.5));

        assert_eq!(
            playlist,
            "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:5\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-INDEPENDENT-SEGMENTS\n\
             #EXT-X-START:TIME-OFFSET=5.500,PRECISE=YES\n#EXT-X-MAP:URI=\"init.mp4\"\n\
             #EXTINF:5.00000,\n0.m4s\n#EXTINF:2.25000,\n1.m4s\n#EXT-X-ENDLIST\n"
        );
    }

    #[test]
    fn splits_converted_video_between_frames() {
        let rate = FrameRate { numerator: 24_000, denominator: 1_001 };
        let plan = Plan::with_frame_rate(rate, 0, from_seconds(3600.0));

        // 48 frames
        assert_eq!(rate.frames_per_segment(), 48);
        assert_eq!(plan.start(1), 180_180);
        // No rounding errors add up
        assert_eq!(plan.start(1_000), 180_180_000);
        assert_eq!(plan.segment_count(), 1_798);
        assert!((to_seconds(plan.duration) - 3600.0).abs() < 0.03);
    }

    #[test]
    fn avoids_a_very_short_last_segment() {
        let rate = FrameRate { numerator: 25, denominator: 1 };

        assert_eq!(starts(&Plan::with_frame_rate(rate, 0, from_seconds(4.2))), [0.0, 2.0]);
        assert_eq!(starts(&Plan::with_frame_rate(rate, 0, from_seconds(4.6))), [0.0, 2.0, 4.0]);
        assert_eq!(starts(&Plan::with_frame_rate(rate, 0, 1)), [0.0]);
        // The first frame is close to the origin
        assert_eq!(Plan::with_frame_rate(rate, from_seconds(1.41), from_seconds(4.0)).origin, from_seconds(1.4));
    }
}
