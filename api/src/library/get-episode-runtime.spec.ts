import { describe, expect, it } from "vitest";

import { getEpisodeRuntime } from "./get-episode-runtime";

describe("getEpisodeRuntime", () => {
    it("prefers the length of the file", () => {
        expect(getEpisodeRuntime([{ durationMs: 1_324_000, detectedEpisodes: [1] }], 11)).toBe(22);
    });

    it("uses the metadata source for a file with several episodes", () => {
        expect(getEpisodeRuntime([{ durationMs: 2_640_000, detectedEpisodes: [1, 2] }], 22)).toBe(22);
    });

    it("uses the metadata source without a known length", () => {
        expect(getEpisodeRuntime([{ durationMs: null, detectedEpisodes: [1] }], 22)).toBe(22);
        expect(getEpisodeRuntime([], null)).toBeNull();
    });
});
