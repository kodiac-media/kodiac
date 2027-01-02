import { describe, expect, it } from "vitest";

import { type EpisodePlace, type NumberedFile, placeEpisodes } from "./place-episodes";

const counts = [
    { season: 0, episodes: 3 },
    { season: 2, episodes: 12 },
    { season: 1, episodes: 25 },
];
// The metadata source continues the numbers itself
const continuousCounts = [
    { season: 1, episodes: 62, firstNumber: 1 },
    { season: 2, episodes: 74, firstNumber: 63 },
];

const range = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, index) => first + index);
const createFiles = (season: number | null, first: number, last: number): NumberedFile[] =>
    range(first, last).map((episode) => ({ season, episodes: [episode] }));
const place = (files: NumberedFile[], seasons = counts, previous?: EpisodePlace[][]) =>
    placeEpisodes(files, seasons, previous).map((places) => places.map(({ season, episode }) => `${season}x${episode}`).join());

describe("placeEpisodes", () => {
    it("keeps the season of the file", () => {
        expect(place([{ season: 0, episodes: [30] }])).toEqual(["0x30"]);
        expect(place([...createFiles(1, 1, 25), ...createFiles(2, 1, 13)]).at(-1)).toBe("2x13");
    });

    it("converts numbers without a season", () => {
        expect(place([{ episodes: [25] }, { season: null, episodes: [26, 27] }])).toEqual(["1x25", "2x1,2x2"]);
    });

    it("puts episodes that are not known yet into the last season", () => {
        expect(place([{ episodes: [40] }])).toEqual(["2x15"]);
    });

    it("uses the numbers of the files without metadata", () => {
        expect(place([{ episodes: [5] }], [])).toEqual(["1x5"]);
        expect(place(createFiles(2, 20, 21), [])).toEqual(["2x20", "2x21"]);
    });

    it("converts numbers that continue although the files have a season", () => {
        const places = place([...createFiles(1, 1, 19), ...createFiles(2, 20, 37), { season: 0, episodes: [1] }]);
        expect([places[19], places[24], places[25], places[36], places[37]]).toEqual(["1x20", "1x25", "2x1", "2x12", "0x1"]);
    });

    it("converts numbers of a series whose files are all in season 1", () => {
        expect(place(createFiles(1, 1, 37)).slice(24, 26)).toEqual(["1x25", "2x1"]);
    });

    it("converts numbers that continue although only a later season exists", () => {
        expect(place(createFiles(2, 26, 37))).toEqual(range(1, 12).map((episode) => `2x${episode}`));
        // These can be bonus episodes of season 2
        expect(place(createFiles(2, 20, 37))[0]).toBe("2x20");
    });

    it("keeps the numbers if the files don't end with a season", () => {
        // Somewhere the files count an episode that the metadata source does not have, so all later ones would be wrong
        expect(place([...createFiles(1, 1, 19), ...createFiles(2, 20, 36)]).at(-1)).toBe("2x36");
        expect(place(createFiles(1, 1, 36)).at(-1)).toBe("1x36");
    });

    it("keeps bonus episodes at the end of season 1", () => {
        expect(place(createFiles(1, 1, 26)).at(-1)).toBe("1x26");
    });

    it("supports a metadata source that continues the numbers", () => {
        expect(place(createFiles(1, 1, 136), continuousCounts).slice(61, 64)).toEqual(["1x62", "2x63", "2x64"]);
        expect(place([...createFiles(1, 1, 62), ...createFiles(2, 1, 74)], continuousCounts).slice(61, 63)).toEqual(["1x62", "2x63"]);
        expect(place(createFiles(2, 63, 64), continuousCounts)).toEqual(["2x63", "2x64"]);
    });

    it("finds the season by the number if the folders have other seasons than a metadata source that continues the numbers", () => {
        // For example `Season 2/One Piece - 009.mkv`
        const files = [...createFiles(1, 1, 8), ...createFiles(2, 9, 30), ...createFiles(3, 31, 70)];
        expect([8, 30, 61, 62].map((index) => place(files, continuousCounts)[index])).toEqual(["1x9", "1x31", "1x62", "2x63"]);
        expect(place([...createFiles(1, 1, 8), ...createFiles(2, 9, 9)], continuousCounts)).toEqual(range(1, 9).map((episode) => `1x${episode}`));
    });

    it("only starts again in a season of a metadata source that continues the numbers if this is certain", () => {
        expect(place(createFiles(2, 1, 3), continuousCounts)).toEqual(["2x63", "2x64", "2x65"]);
        expect(place([...createFiles(1, 1, 62), ...createFiles(2, 9, 9)], continuousCounts).at(-1)).toBe("2x71");
        expect(place(createFiles(2, 9, 9), continuousCounts)).toEqual(["2x9"]);
        expect(place(createFiles(2, 9, 80), continuousCounts)[0]).toBe("1x9");
        // The first file was deleted
        expect(place(createFiles(2, 2, 3), continuousCounts, [[{ season: 2, episode: 64 }], [{ season: 2, episode: 65 }]])).toEqual(["2x64", "2x65"]);
    });

    it("uses the numbers of a metadata source that leaves out some of them", () => {
        const withGap = [
            { season: 1, episodes: 60, firstNumber: 1 },
            { season: 2, episodes: 74, firstNumber: 63 },
        ];
        expect(place([{ episodes: [65] }], withGap)).toEqual(["2x65"]);
        // The last file is not the end of a season
        expect(place(createFiles(1, 1, 120), withGap).slice(61, 64)).toEqual(["1x62", "2x63", "2x64"]);
    });

    describe("of a running series", () => {
        const files = [...createFiles(1, 1, 19), ...createFiles(2, 20, 37)];
        const placed = placeEpisodes(files, counts);

        it("keeps the converted numbers if the metadata source knows a new episode", () => {
            const longer = counts.map((count) => (count.season === 2 ? { ...count, episodes: 13 } : count));
            expect(place(files, longer, placed)).toEqual(place(files));
            expect(place(files, longer).at(-1)).toBe("2x37");
        });

        it("keeps the converted numbers if a file is deleted", () => {
            expect(place(files.slice(0, -1), counts, placed).at(-1)).toBe("2x11");
        });

        it("converts the numbers from the first file on if the seasons start at the same episodes", () => {
            expect(place([...createFiles(1, 1, 25), ...createFiles(2, 26, 27)]).slice(-2)).toEqual(["2x1", "2x2"]);
        });
    });
});
