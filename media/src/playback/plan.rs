//! Splits a video into segments that start at keyframes, because copied video cannot be cut anywhere else.

use std::fmt::Write;

use crate::playback::keyframes::KeyframeIndex;

/// Time base of all timestamps in this module and of the video in the segments
pub const TICKS_PER_SECOND: i64 = 90_000;
/// Short segments start faster, because playback only starts with a complete segment.
const TARGET_DURATION: i64 = 2 * TICKS_PER_SECOND;
const MIN_LAST_DURATION: i64 = TICKS_PER_SECOND / 2;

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
}
