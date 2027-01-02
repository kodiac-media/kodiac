import { describe, expect, it } from "vitest";

import { splitSeasons } from "./split-seasons";

/** Weekly episodes from each start date */
function createSeason(number: number, ...parts: [start: string, count: number][]) {
    const dates = parts.flatMap(([start, count]) =>
        Array.from({ length: count }, (_, week) => new Date(Date.parse(start) + week * 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)),
    );
    const episodes = dates.map((airDate, index) => ({
        number: index + 1,
        airDate,
        runtimeMinutes: 24,
        stillPath: null,
        translations: { de: { name: null, overview: null }, en: { name: null, overview: null } },
    }));
    return { number, posterPath: `/${number}.jpg`, episodes };
}

const soloLeveling = [createSeason(0, ["2024-01-01", 1]), createSeason(1, ["2024-01-07", 12], ["2025-01-05", 13])];
const getLengths = (seasons: ReturnType<typeof splitSeasons>) => seasons.map(({ number, episodes }) => [number, episodes.length]);

describe("splitSeasons", () => {
    it("splits a season at the break if the files have more seasons", () => {
        const seasons = splitSeasons(soloLeveling, [
            { season: 1, episode: 12 },
            { season: 2, episode: 13 },
        ]);
        expect(getLengths(seasons)).toEqual([
            [0, 1],
            [1, 12],
            [2, 13],
        ]);
        expect(seasons[2]).toMatchObject({ metadataNumber: 1, posterPath: "/1.jpg" });
        expect(seasons[2].episodes[0]).toMatchObject({ number: 1, metadataSeason: 1, metadataNumber: 13, airDate: "2025-01-05" });
    });

    it("moves the following seasons", () => {
        const source = [createSeason(1, ["2020-01-01", 10], ["2021-01-01", 10]), createSeason(2, ["2022-01-01", 8])];
        const seasons = splitSeasons(source, [{ season: 3, episode: 8 }]);
        expect(getLengths(seasons)).toEqual([
            [1, 10],
            [2, 10],
            [3, 8],
        ]);
        expect(seasons[2].episodes[0]).toMatchObject({ metadataSeason: 2, metadataNumber: 1 });
    });

    it("keeps the seasons if the files don't need more, have no break or don't fit", () => {
        const unchanged = [
            [0, 1],
            [1, 25],
        ];
        expect(getLengths(splitSeasons(soloLeveling, [{ season: 1, episode: 25 }]))).toEqual(unchanged);
        expect(getLengths(splitSeasons(soloLeveling, [{ season: 3, episode: 1 }]))).toEqual(unchanged);
        expect(getLengths(splitSeasons(soloLeveling, [{ season: 2, episode: 14 }]))).toEqual(unchanged);
    });

    it("splits like complete files if there are no breaks", () => {
        const source = [createSeason(1, ["2004-10-05", 30]), createSeason(2, ["2022-10-11", 13])];
        const files = [20, 4, 6].map((episode, index) => ({ season: index + 1, episode }));
        const seasons = splitSeasons(source, files);
        expect(getLengths(seasons)).toEqual([
            [1, 20],
            [2, 4],
            [3, 6],
            [4, 13],
        ]);
        expect(seasons[2].episodes[0]).toMatchObject({ number: 1, metadataSeason: 1, metadataNumber: 25 });
        expect(getLengths(splitSeasons(source, files.slice(1)))).toEqual([
            [1, 30],
            [2, 13],
        ]);
    });

    it("uses more breaks if the files only fit then or are complete", () => {
        const source = [createSeason(1, ["2023-04-12", 11], ["2024-07-03", 13], ["2026-01-14", 11])];
        const expected = [
            [1, 11],
            [2, 13],
            [3, 11],
        ];
        expect(
            getLengths(
                splitSeasons(source, [
                    { season: 1, episode: 11 },
                    { season: 2, episode: 12 },
                ]),
            ),
        ).toEqual(expected);
        expect(getLengths(splitSeasons(source, [{ season: 2, episode: 13 }]))).toEqual(expected);
    });

    describe("with the first file of a season that the metadata source does not know yet", () => {
        const files = [
            { season: 1, episode: 25 },
            { season: 2, episode: 12 },
        ];
        const split = [
            [1, 25],
            [2, 12],
        ];

        it("splits the other seasons like the files", () => {
            const source = [createSeason(1, ["2006-10-03", 37])];
            expect(getLengths(splitSeasons(source, files))).toEqual(split);
            expect(getLengths(splitSeasons(source, [...files, { season: 3, episode: 1 }]))).toEqual(split);
        });

        it("keeps the previous split if the metadata source has more episodes", () => {
            const source = [createSeason(1, ["2006-10-03", 40])];
            const starts = [1, 26].map((metadataNumber) => ({ metadataSeason: 1, metadataNumber }));
            expect(getLengths(splitSeasons(source, [...files, { season: 3, episode: 1 }], starts))).toEqual([
                [1, 25],
                [2, 15],
            ]);
        });
    });
});
