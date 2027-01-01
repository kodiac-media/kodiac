import { describe, expect, it } from "vitest";

import { getEpisodesInFile, isFirstInFile } from "./episodes-in-file";

const createEpisode = (number: number, season = "1") => ({ id: `${season}-${number}`, number, season: { id: season } });
const [first, second] = [createEpisode(1), createEpisode(2)];

describe("getEpisodesInFile", () => {
    it("returns all episodes in the order of their numbers", () => {
        expect(getEpisodesInFile(second, [{ episodes: [second, first] }])).toEqual([first, second]);
        expect(isFirstInFile(first, [{ episodes: [second, first] }])).toBe(true);
        expect(isFirstInFile(second, [{ episodes: [second, first] }])).toBe(false);
    });

    it("prefers a file with only this episode", () => {
        expect(getEpisodesInFile(second, [{ episodes: [first, second] }, { episodes: [second] }])).toEqual([second]);
    });

    it("ignores other seasons", () => {
        const next = createEpisode(1, "2");
        expect(isFirstInFile(second, [{ episodes: [second, next] }])).toBe(true);
        expect(isFirstInFile(next, [{ episodes: [second, next] }])).toBe(true);
    });

    it("returns the episode itself without a file", () => {
        expect(getEpisodesInFile(first, [])).toEqual([first]);
    });
});
