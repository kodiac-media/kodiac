import { describe, expect, it } from "vitest";

import { formatDuration, getChannelName, getCodecName, getContainerName } from "./streamFormats";

describe("streamFormats", () => {
    it("formats durations", () => {
        expect(formatDuration(7_694_000)).toBe("2:08:14");
        expect(formatDuration(59_600)).toBe("0:01:00");
    });

    it("names formats and falls back to the name from the file", () => {
        expect(getCodecName("eac3")).toBe("E-AC-3");
        expect(getCodecName("cook")).toBe("COOK");
        expect(getChannelName(6)).toBe("5.1");
        expect(getChannelName(4)).toBe("4");
        expect(getContainerName("matroska,webm")).toBe("Matroska");
        expect(getContainerName("mov,mp4,m4a,3gp,3g2,mj2")).toBe("MP4");
    });
});
