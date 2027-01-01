import { describe, expect, it } from "vitest";

import { findEpisodesByName } from "./find-episodes-by-name";

const episodes = [
    { season: 1, number: 1, names: ["Mermaid Man and Barnacle Boy"] },
    { season: 2, number: 1, names: ["Mermaid Man & Barnacle Boy III", "Heldenhafte Urlaubsvertreter"] },
    { season: 2, number: 2, names: ["Squirrel Jokes", "Eichhörnchen-Witze"] },
    { season: 2, number: 3, names: ["Culture Shock", "Kulturschock"] },
    { season: 2, number: 4, names: ["F.U.N."] },
    { season: 2, number: 5, names: ["The Salty Sponge"] },
    { season: 2, number: 6, names: ["The Trial (1)"] },
    { season: 2, number: 7, names: ["The Trial (2)"] },
];
const find = (name: string, hasSeveralEpisodes = true) =>
    findEpisodesByName({ path: `Show/Season 02/Show (1999) - S02E09 - ${name}.mkv`, season: 2, number: 9 }, episodes, hasSeveralEpisodes).map(
        ({ season, number }) => `${season}x${number}`,
    );

describe("findEpisodesByName", () => {
    it("ignores spaces, punctuation, umlauts, and the kind of numerals", () => {
        expect(find("Mermaidman and Barnacleboy 3 Squirrel Jokes")).toEqual(["2x1", "2x2"]);
        expect(find("Culture Shock FUN")).toEqual(["2x3", "2x4"]);
        expect(find("Eichhoernchen Witze + Kulturschock")).toEqual(["2x2", "2x3"]);
        expect(find("Culture.Shock.&.F.U.N.1080p.WEB-DL")).toEqual(["2x3", "2x4"]);
    });

    it("finds names with typos and without articles", () => {
        expect(find("Salty Sponge & Cultur Schock")).toEqual(["2x3", "2x5"]);
        expect(find("Squirel Joke", false)).toEqual(["2x2"]);
    });

    it("distinguishes names by their number", () => {
        expect(find("The Trial 2", false)).toEqual(["2x7"]);
        expect(find("The Trial 3", false)).toEqual([]);
        expect(find("Mermaid Man and Barnacle Boy IV")).toEqual([]);
        expect(find("Squirrel Jokes Part 2")).toEqual([]);
    });

    it("ignores unknown names", () => {
        expect(find("Something Completely Different")).toEqual([]);
        expect(findEpisodesByName({ path: "Show/S02E01.mkv", season: 2, number: 1 }, episodes, true)).toEqual([]);
    });
});
