import { describe, expect, it } from "vitest";

import { placeEpisode } from "./place-episodes";

const counts = [
    { season: 0, episodes: 3 },
    { season: 2, episodes: 12 },
    { season: 1, episodes: 25 },
];

describe("placeEpisode", () => {
    it("keeps the season of the file", () => {
        expect(placeEpisode({ season: 0, episode: 30 }, counts)).toEqual({ season: 0, episode: 30 });
    });

    it("converts numbers that continue across seasons", () => {
        expect(placeEpisode({ episode: 25 }, counts)).toEqual({ season: 1, episode: 25 });
        expect(placeEpisode({ season: null, episode: 26 }, counts)).toEqual({ season: 2, episode: 1 });
    });

    it("puts episodes that are not known yet into the last season", () => {
        expect(placeEpisode({ episode: 40 }, counts)).toEqual({ season: 2, episode: 15 });
    });

    it("uses the first season without metadata", () => {
        expect(placeEpisode({ episode: 5 }, [])).toEqual({ season: 1, episode: 5 });
    });
});
