import { describe, expect, it } from "vitest";

import { TitleType } from "../entities/library.enums";
import { findAnimePlace, getAnimeKey, pickCertainNames, placeAnimeEpisodes, readAnimeNames } from "./anime-names";

const names = `<?xml version="1.0" encoding="UTF-8"?>
<animetitles>
  <anime aid="9541">
    <title type="main" xml:lang="x-jat">Shingeki no Kyojin</title>
    <title type="official" xml:lang="es">Ataque a los Titanes</title>
    <title type="official" xml:lang="ja">進撃の巨人</title>
    <title type="short" xml:lang="en">AoT</title>
  </anime>
  <anime aid="11829">
    <title type="main" xml:lang="x-jat">Kimi &amp; Na wa.</title>
  </anime>
  <anime aid="1">
    <title type="main" xml:lang="en">Not in TMDB</title>
  </anime>
</animetitles>`;
const mappings = `<?xml version="1.0" encoding="utf-8"?>
<anime-list>
  <anime anidbid="9541" tvdbid="267440" defaulttvdbseason="1" tmdbtv="1429" tmdbseason="1" tmdboffset="" tmdbid="" imdbid="">
    <name>Shingeki no Kyojin</name>
  </anime>
  <anime anidbid="11829" tvdbid="movie" defaulttvdbseason="1" tmdbtv="" tmdbseason="" tmdboffset="" tmdbid="372058,5" imdbid="tt5311514"/>
  <anime anidbid="1" tvdbid="" defaulttvdbseason="" tmdbtv="" tmdbseason="" tmdboffset="" tmdbid="" imdbid=""/>
</anime-list>`;

const place = { type: TitleType.series, metadataId: "85937", episodeOffset: 0 };

describe("getAnimeKey", () => {
    it("ignores spaces, years and articles", () => {
        expect(getAnimeKey("Dragonball")).toBe(getAnimeKey("Dragon Ball"));
        expect(getAnimeKey("Hunter x Hunter (2011)")).toBe(getAnimeKey("Hunter X Hunter"));
        expect(getAnimeKey("The Promised Neverland")).toBe(getAnimeKey("Promised Neverland"));
    });

    it("keeps names that consist of a year or an article", () => {
        expect(getAnimeKey("86")).toBe("86");
        expect(getAnimeKey("A")).toBe("a");
    });
});

describe("readAnimeNames", () => {
    it("joins the names with their entry in TMDB", () => {
        const result = readAnimeNames(names, mappings);

        expect(result.map(({ key }) => key)).toEqual(["shingekinokyojin", "ataquealostitanes", "進撃の巨人", "aot", "kimiandnawa", "kimiandnawa"]);
        expect(result[1]).toEqual({
            key: "ataquealostitanes",
            type: TitleType.series,
            isOfficial: true,
            anidbId: 9541,
            metadataId: "1429",
            season: 1,
            episodeOffset: 0,
        });
        expect(result[3].isOfficial).toBe(false);
        expect(result.slice(4)).toMatchObject([
            { type: TitleType.movie, metadataId: "372058", season: null },
            { type: TitleType.movie, metadataId: "5" },
        ]);
    });
});

describe("names with a translation", () => {
    it("also finds the original name alone, but less certain", () => {
        const result = readAnimeNames(names.replace("進撃の巨人", "進撃の巨人 Attack on Titan"), mappings);

        expect(result.filter(({ key }) => key.startsWith("進"))).toMatchObject([
            { key: "進撃の巨人attackontitan", isOfficial: true },
            { key: "進撃の巨人", isOfficial: false },
        ]);
    });
});

describe("pickCertainNames", () => {
    it("only uses short names without an official one", () => {
        const official = { isOfficial: true };
        const short = { isOfficial: false };

        expect(pickCertainNames([short, official])).toEqual([official]);
        expect(pickCertainNames([short])).toEqual([short]);
    });
});

describe("findAnimePlace", () => {
    const names = [
        { ...place, season: 3, isOfficial: true },
        { ...place, metadataId: "5", season: 2, isOfficial: true },
    ];

    it("returns the place in the entry that the title is assigned to", () => {
        expect(findAnimePlace(names, "85937")).toBe(names[0]);
        expect(findAnimePlace(names, "5")).toBe(names[1]);
    });

    it("returns nothing for a title that is assigned to another entry", () => {
        expect(findAnimePlace(names, "999")).toBeUndefined();
        expect(findAnimePlace(names, null)).toBeUndefined();
    });

    it("returns nothing if the name stands for several seasons", () => {
        expect(findAnimePlace([names[0], { ...names[0], season: 2 }], "85937")).toBeUndefined();
    });

    it("returns the first part if the name stands for several parts of a season", () => {
        const parts = [16, 0, 28].map((episodeOffset) => ({ ...place, season: 4, episodeOffset, isOfficial: true }));

        expect(findAnimePlace(parts, "85937")).toBe(parts[1]);
    });

    it("prefers official names of this entry", () => {
        expect(findAnimePlace([{ ...names[0], season: 2, isOfficial: false }, names[0]], "85937")).toBe(names[0]);
    });
});

describe("placeAnimeEpisodes", () => {
    const placeOne = (season: number | null, episodes: number[], animePlace?: Parameters<typeof placeAnimeEpisodes>[1]) =>
        placeAnimeEpisodes([{ season, episodes }], animePlace, [])[0];

    it("converts the numbers of a later season", () => {
        const laterSeason = { ...place, season: 3, episodeOffset: 7 };

        expect(placeOne(null, [5], laterSeason)).toEqual({ season: 3, episodes: [12] });
        expect(placeOne(1, [1, 2], laterSeason)).toEqual({ season: 3, episodes: [8, 9] });
    });

    it("keeps the numbers of the first season, of another season, of specials and of an unknown one", () => {
        expect(placeOne(null, [30], { ...place, season: 1 })).toEqual({ season: null, episodes: [30] });
        expect(placeOne(null, [30], { ...place, season: null })).toEqual({ season: null, episodes: [30] });
        expect(placeOne(2, [5], { ...place, season: 3 })).toEqual({ season: 2, episodes: [5] });
        expect(placeOne(0, [5], { ...place, season: 3 })).toEqual({ season: 0, episodes: [5] });
        expect(placeOne(null, [30])).toEqual({ season: null, episodes: [30] });
    });

    describe("with own seasons of the files", () => {
        // For example `Bleach Thousand-Year Blood War`, which is season 2 of Bleach in TMDB and has several parts
        const bloodWar = { ...place, season: 2 };
        const parts = [{ ...place, season: 1 }, { ...place, season: 2, episodeOffset: 13 }, bloodWar, { ...bloodWar }];
        const placeAll = (...files: [season: number, episode: number][]) =>
            placeAnimeEpisodes(
                files.map(([season, episode]) => ({ season, episodes: [episode] })),
                bloodWar,
                parts,
            ).map(({ season, episodes }) => `${season}x${episodes}`);

        it("places their second season after the first one", () => {
            expect(placeAll([1, 1], [1, 13], [2, 1])).toEqual(["2x1", "2x13", "2x14"]);
        });

        it("supports numbers that continue in the second season", () => {
            expect(placeAll([1, 13], [2, 14], [2, 15])).toEqual(["2x13", "2x14", "2x15"]);
        });

        it("never puts an unknown season on other episodes", () => {
            expect(placeAll([1, 1], [2, 1], [3, 1], [4, 1])).toEqual(["2x1", "2x14", "3x1", "4x1"]);
        });
    });
});
