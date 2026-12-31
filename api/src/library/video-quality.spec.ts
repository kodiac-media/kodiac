import { describe, expect, it } from "vitest";

import { VideoQuality } from "./dto/title-file-summary.object";
import { getVideoQuality } from "./video-quality";

describe("getVideoQuality", () => {
    it.each([
        [3840, 2160, VideoQuality.uhd],
        [3840, 1600, VideoQuality.uhd],
        [1920, 800, VideoQuality.fullHd],
        [1440, 1080, VideoQuality.fullHd],
        [1280, 720, VideoQuality.hd],
        [720, 576, VideoQuality.sd],
    ])("detects %ix%i as %s", (width, height, quality) => {
        expect(getVideoQuality({ width, height })).toBe(quality);
    });
});
