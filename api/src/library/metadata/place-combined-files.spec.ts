import { describe, expect, it } from "vitest";

import { type KnownEpisode, placeCombinedFiles } from "./place-combined-files";

/** Season 2 of SpongeBob in TMDB: number of episodes per day. The single ones are longer. */
const days = [2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2];
const spongeBob: SeasonEpisode[] = days
    .flatMap((count, day) =>
        Array.from({ length: count }, () => ({ airDate: `2001-01-${String(day + 1).padStart(2, "0")}`, runtimeMinutes: count === 1 ? 24 : 11 })),
    )
    .map((episode, index) => ({ ...episode, number: index + 1, names: [] }));

const createFile = (number: number, minutes = 23, name = "") => ({
    path: `SpongeBob/Season 02/SpongeBob S02E${String(number).padStart(2, "0")}${name}.mkv`,
    season: 2,
    number,
    durationMs: minutes * 60_000,
});
const createFiles = (numbers: number[], minutes?: number) => numbers.map((number) => createFile(number, minutes));
type SeasonEpisode = Omit<KnownEpisode, "season"> & { season?: number };
const place = (files: ReturnType<typeof createFile>[], episodes: SeasonEpisode[], assignedFiles = 0) => {
    const known = episodes.map((episode) => ({ season: 2, ...episode }));
    const places = placeCombinedFiles(files, known, new Map([[2, assignedFiles]]));
    // Numbers for the season of the files, otherwise for example `S3E1`
    return Object.fromEntries(
        [...places].map(([{ number }, found]) => [number, found.map(({ season, episode }) => (season === 2 ? episode : `S${season}E${episode}`))]),
    );
};

describe("placeCombinedFiles", () => {
    it("finds the episodes of the same day", () => {
        const result = place(createFiles([1, 2, 4, 5, 6, 19]), spongeBob);
        expect(result).toEqual({ 1: [1, 2], 2: [3, 4], 4: [7, 8], 5: [9], 6: [10, 11], 19: [35, 36] });
    });

    it("puts files after the last known episode behind it", () => {
        const numbers = Array.from({ length: 20 }, (_, index) => index + 1);
        expect(place(createFiles(numbers), spongeBob)[20]).toEqual([37]);
    });

    it("uses only the length if the parts have different dates and all files exist", () => {
        const episodes = Array.from({ length: 6 }, (_, index) => ({
            number: index + 1,
            airDate: `2010-01-0${index + 1}`,
            runtimeMinutes: 11,
            names: [],
        }));
        expect(place(createFiles([1, 2, 3]), episodes)).toEqual({ 1: [1, 2], 2: [3, 4], 3: [5, 6] });
        expect(place(createFiles([1, 2]), episodes)).toEqual({});
        expect(place(createFiles([1, 2]), episodes, 1)).toEqual({ 1: [1, 2], 2: [3, 4] });
    });

    it("keeps files with a single episode", () => {
        expect(place(createFiles([1, 2, 3], 11), spongeBob)).toEqual({});
        const sameDay = Array.from({ length: 8 }, (_, index) => ({ number: index + 1, airDate: "2020-01-01", runtimeMinutes: 45, names: [] }));
        expect(place(createFiles([1, 2, 3], 50), sameDay)).toEqual({});
        expect(place(createFiles([1, 2, 3], 50), [])).toEqual({});
    });

    it("prefers the names in the file name", () => {
        const episodes = [
            { number: 1, runtimeMinutes: 11, names: ["Something Smells", "Mundgeruch"] },
            { number: 2, runtimeMinutes: 11, names: ["Bossy Boots", "Die Kuschel-Krabbe"] },
            { number: 3, runtimeMinutes: 11, names: ["Your Shoe's Untied"] },
            { number: 4, runtimeMinutes: 11, names: ["Squid's Day Off"] },
        ];
        const files = [
            createFile(1, 23, " - Your Shoe's Untied & Squid's Day Off [1080p]"),
            createFile(2, 23, " - Mundgeruch + Die Kuschel-Krabbe.German.DL.1080p"),
        ];
        expect(place(files, episodes)).toEqual({ 1: [3, 4], 2: [1, 2] });
    });

    it("ignores names that are only a small part of the file name or not unique", () => {
        const episodes = [
            { number: 1, runtimeMinutes: 22, names: ["Home"] },
            { number: 2, runtimeMinutes: 22, names: ["Part"] },
            { number: 3, runtimeMinutes: 22, names: ["Part"] },
        ];
        expect(place([createFile(3, 22, " - The Long Way Back Home Again"), createFile(2, 22, " - Part")], episodes)).toEqual({});
    });

    describe("with another order than the metadata source", () => {
        const day = (date: string, season: number, number: number, ...names: string[]) => ({
            season,
            number,
            names,
            airDate: date,
            runtimeMinutes: 11,
        });
        const episodes = [
            day("2000-10-26", 2, 1, "Mundgeruch", "Something Smells"),
            day("2000-10-26", 2, 2, "Die Kuschel-Krabbe", "Bossy Boots"),
            day("2000-11-02", 2, 3, "Hey, dein Schuh ist offen", "Your Shoe's Untied"),
            day("2000-11-02", 2, 4, "Der Stellvertreter", "Squid's Day Off"),
            day("2000-11-27", 2, 5, "Heldenhafte Urlaubsvertreter", "Mermaid Man & Barnacle Boy III"),
            day("2000-11-27", 2, 6, "Eichhörnchen-Witze", "Squirrel Jokes"),
            day("1999-08-21", 1, 1, "Superhelden im Ruhestand", "Mermaid Man and Barnacle Boy"),
            day("2002-09-06", 3, 1, "Nachtschicht", "Graveyard Shift"),
            day("2002-09-06", 3, 2, "Krosse Liebe", "Krusty Love"),
        ];
        const swapped = [createFile(1, 23, " - Your Shoe's Untied & Squid's Day Off"), createFile(2, 23, " - Something Smells & Bossy Boots")];

        it("completes a pair of which only one name is known", () => {
            const files = [...swapped, createFile(3, 23, " - Die Rückkehr von Meerjungfraumann und Blaubarschbube - Eichhoernchen-Witze")];
            expect(place(files, episodes)).toEqual({ 1: [3, 4], 2: [1, 2], 3: [5, 6] });
        });

        it("prefers the own season if a name contains one of another season", () => {
            const files = [...swapped, createFile(3, 23, " - Mermaid Man and Barnacle Boy 3 + Squirrel Jokes")];
            expect(place(files, episodes)[3]).toEqual([5, 6]);
            expect(place([...swapped, createFile(3, 23, " - Mermaid Man and Barnacle Boy 3 + Unknown")], episodes)[3]).toEqual([5, 6]);
        });

        it("finds episodes that the metadata source has in another season", () => {
            expect(place([...swapped, createFile(3, 23, " - Graveyard Shift & Krusty Love")], episodes)[3]).toEqual(["S3E1", "S3E2"]);
        });

        it("does not hide unknown files behind others", () => {
            expect(place([...swapped, createFile(3), createFile(4)], episodes)).toMatchObject({ 3: [9], 4: [10] });
            expect(
                place([createFile(1, 11, " - Something Smells"), createFile(2, 11, " - Your Shoe's Untied"), createFile(3, 11)], episodes)[3],
            ).toEqual([9]);
        });

        it("gives the only file that is left to the only gap", () => {
            expect(place([...swapped, createFile(3)], episodes)[3]).toEqual([5, 6]);
            expect(place([...swapped, createFile(3, 45)], episodes)[3]).toEqual([9]);
        });

        it("does not put a file with the name of another one behind it", () => {
            const files = [...swapped, createFile(3, 23, " - Mermaidman and Barnacleboy III Squirrel Jokes"), createFile(4, 23, " - Squirrel Jokes")];
            expect(place(files, episodes)).toMatchObject({ 3: [5, 6], 4: [10] });
        });

        it("finds the episodes of a file with several numbers only if all of them are known", () => {
            const numbered = (name: string) => ({ ...createFile(3, 23, name), hasSeveralNumbers: true });
            expect(place([...swapped, numbered(" - Mermaid Man & Barnacle Boy III & Squirrel Jokes")], episodes)[3]).toEqual([5, 6]);
            expect(place([...swapped, numbered(" - Squirrel Jokes")], episodes)[3]).toBeUndefined();
        });

        it("searches single episodes only in their own season", () => {
            expect(place([createFile(3, 11, " - Krusty Love")], episodes)).toEqual({});
        });
    });
});
