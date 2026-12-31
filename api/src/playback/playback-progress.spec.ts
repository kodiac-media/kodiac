import { describe, expect, it } from "vitest";

import { getResumePosition, hasReachedEnd, pickEpisodeToWatch } from "./playback-progress";

describe("hasReachedEnd", () => {
    it.each([
        [0, 1000, false],
        [899, 1000, false],
        [900, 1000, true],
        [1000, 1000, true],
        [0, 0, false],
    ])("position %i of %i: %s", (positionMs, durationMs, expected) => {
        expect(hasReachedEnd({ positionMs, durationMs })).toBe(expected);
    });
});

describe("getResumePosition", () => {
    it("starts again after the end", () => {
        expect(getResumePosition({ positionMs: 500, durationMs: 1000 })).toBe(500);
        expect(getResumePosition({ positionMs: 950, durationMs: 1000 })).toBe(0);
    });
});

describe("pickEpisodeToWatch", () => {
    const episodes = [{ id: "1" }, { id: "2" }, { id: "3" }];
    const progress = (positionMs: number, day: number) => ({
        positionMs,
        durationMs: 1000,
        isWatched: positionMs >= 900,
        lastWatchedAt: new Date(2026, 0, day),
    });

    it("starts with the first episode", () => {
        expect(pickEpisodeToWatch(episodes, new Map())?.id).toBe("1");
        expect(pickEpisodeToWatch([], new Map())).toBeUndefined();
    });

    it("continues the last episode or the one after it", () => {
        expect(pickEpisodeToWatch(episodes, new Map([["2", progress(300, 1)]]))?.id).toBe("2");
        expect(pickEpisodeToWatch(episodes, new Map([["2", progress(950, 1)]]))?.id).toBe("3");
    });

    it("uses the episode that was watched last, not the highest one", () => {
        const states = new Map([
            ["1", progress(200, 5)],
            ["3", progress(950, 1)],
        ]);

        expect(pickEpisodeToWatch(episodes, states)?.id).toBe("1");
    });

    it("starts again after the last episode", () => {
        expect(pickEpisodeToWatch(episodes, new Map([["3", progress(1000, 1)]]))?.id).toBe("1");
    });
});
