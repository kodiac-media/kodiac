import { describe, expect, it } from "vitest";

import { getEpisodeRuntime, getFileRuntime } from "./get-episode-runtime";

describe("getEpisodeRuntime", () => {
    it("prefers the length of the file", () => {
        expect(getEpisodeRuntime([{ durationMs: 1_324_000, episodes: [1] }], 11)).toBe(22);
    });

    it("uses the metadata source for a file with several episodes", () => {
        expect(getEpisodeRuntime([{ durationMs: 2_640_000, episodes: [1, 2] }], 22)).toBe(22);
    });

    it("uses the metadata source without a known length", () => {
        expect(getEpisodeRuntime([{ durationMs: null, episodes: [1] }], 22)).toBe(22);
        expect(getEpisodeRuntime([], null)).toBeNull();
    });
});

describe("getFileRuntime", () => {
    const episodes = [{ runtimeMinutes: 11 }, { runtimeMinutes: 12 }];

    it("uses the length of the file with the fewest episodes", () => {
        const files = [
            { durationMs: 1_980_000, episodes: [1, 2, 3] },
            { durationMs: 1_440_000, episodes: [1, 2] },
        ];
        expect(getFileRuntime(files, episodes)).toBe(24);
    });

    it("adds the values of the metadata source without a known length", () => {
        expect(getFileRuntime([], episodes)).toBe(23);
        expect(getFileRuntime([], [{ runtimeMinutes: null }])).toBeNull();
    });
});
