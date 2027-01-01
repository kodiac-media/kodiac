import { describe, expect, it } from "vitest";

import { type KnownEpisode, placeCombinedFiles } from "./place-combined-files";

/** Season 2 of SpongeBob in TMDB: number of episodes per day. The single ones are longer. */
const days = [2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2];
const spongeBob: KnownEpisode[] = days
    .flatMap((count, day) =>
        Array.from({ length: count }, () => ({ airDate: `2001-01-${String(day + 1).padStart(2, "0")}`, runtimeMinutes: count === 1 ? 24 : 11 })),
    )
    .map((episode, index) => ({ ...episode, number: index + 1, names: [] }));

const createFile = (number: number, minutes = 23, name = "") => ({
    path: `SpongeBob/Season 02/SpongeBob S02E${String(number).padStart(2, "0")}${name}.mkv`,
    number,
    durationMs: minutes * 60_000,
});
const createFiles = (numbers: number[], minutes?: number) => numbers.map((number) => createFile(number, minutes));
const place = (files: ReturnType<typeof createFile>[], episodes: KnownEpisode[]) =>
    Object.fromEntries([...placeCombinedFiles(files, episodes)].map(([{ number }, numbers]) => [number, numbers]));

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
        expect(
            Object.fromEntries([...placeCombinedFiles(createFiles([1, 2]), episodes, 1)].map(([{ number }, numbers]) => [number, numbers])),
        ).toEqual({
            1: [1, 2],
            2: [3, 4],
        });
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
});
