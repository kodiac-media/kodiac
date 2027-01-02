import { describe, expect, it } from "vitest";

import { suggestEpisode, suggestSeason } from "./suggest-episode";

const episodes = [
    { season: 0, number: 95, names: ["SpongeBob"] },
    { season: 0, number: 96, names: ["SpongeBob Appreciation Day: Patchy's Beach Bash!", "Patchys Strandparty"] },
    { season: 1, number: 1, names: ["Pi"] },
];

describe("suggestEpisode", () => {
    it("finds the longest name in the file name and ignores punctuation", () => {
        const path = "series/SpongeBob (1999)/Season 00/SpongeBob S00 - SpongeBob Appreciation Day - Patchy's Beach Bash!.mkv";
        expect(suggestEpisode(path, episodes)?.number).toBe(96);
    });

    it("finds names in every language", () => {
        expect(suggestEpisode("SpongeBob/Patchys Strandparty.mkv", episodes)?.number).toBe(96);
    });

    it("finds German names with an ampersand", () => {
        const named = [{ season: 19, number: 48, names: ["Die Legende von X,Y und Z!"] }];
        expect(suggestEpisode("Pokemon/Pokemon XYZ - Die Legende von X, Y & Z (Spezial).mkv", named)?.number).toBe(48);
    });

    it("ignores folders, parts of words and very short names", () => {
        expect(suggestEpisode("SpongeBob/SpongeBobs Pi.mkv", episodes)).toBeUndefined();
    });
});

describe("suggestSeason", () => {
    it.each([
        ["series/SpongeBob/Season 01/SpongeBob S00 - Special.mkv", 0],
        ["series/Dark/Staffel 2/Geister.mkv", 2],
        ["series/Dark/Specials/Geister.mkv", 0],
        ["series/Dark/Geister.mkv", null],
    ])("reads the season of %s", (path, season) => {
        expect(suggestSeason(path)).toBe(season);
    });
});
