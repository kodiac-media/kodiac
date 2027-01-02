import { describe, expect, it } from "vitest";

import {
    createContinuousOrders,
    type EpisodeLength,
    isFitting,
    type OrderedFile,
    pickEpisodeOrder,
    placeInOrder,
    placeOutsideOrder,
} from "./episode-order";
import type { EpisodePlace } from "./place-episodes";

const range = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, index) => first + index);
const createFiles = (season: number | null, first: number, last: number, minutes = 24): OrderedFile[] =>
    range(first, last).map((episode) => ({ season, episodes: [episode], durationMs: minutes * 60_000 }));
const createPlaces = (season: number, first: number, last: number): EpisodePlace[] => range(first, last).map((episode) => ({ season, episode }));
const createLengths = (season: number, count: number, runtimeMinutes = 24): EpisodeLength[] =>
    createPlaces(season, 1, count).map((place) => ({ ...place, runtimeMinutes }));
const keepNumbers = (files: OrderedFile[]) => files.map(({ season, episodes }) => episodes.map((episode) => ({ season: season ?? 1, episode })));
const createOrder = (name: string, ...seasons: EpisodePlace[][]) => ({
    name,
    seasons: seasons.map((episodes, index) => ({ number: index + 1, episodes })),
});

describe("isFitting", () => {
    const lengths = [...createLengths(1, 2), { season: 1, episode: 3, runtimeMinutes: null }];

    it("compares the length of the file with the episodes", () => {
        expect(isFitting([{ season: 1, episode: 1 }], 27 * 60_000, lengths)).toBe(true);
        expect(isFitting([{ season: 1, episode: 1 }], 50 * 60_000, lengths)).toBe(false);
        expect(isFitting(createPlaces(1, 1, 2), 48 * 60_000, lengths)).toBe(true);
    });

    it("does not judge incomplete files and unknown lengths", () => {
        expect(isFitting([{ season: 1, episode: 1 }], 40_000, lengths)).toBe(true);
        expect(isFitting([{ season: 1, episode: 1 }], null, lengths)).toBe(true);
        expect(isFitting([{ season: 1, episode: 3 }], 90 * 60_000, lengths)).toBe(true);
    });

    it("finds unknown episodes", () => {
        expect(isFitting([{ season: 1, episode: 4 }], 24 * 60_000, lengths)).toBe(false);
        expect(isFitting([], 24 * 60_000, lengths)).toBe(true);
    });
});

describe("pickEpisodeOrder", () => {
    // The international version has a special after the first two episodes
    const files = createFiles(null, 1, 13);
    const lengths = [...createLengths(0, 3), ...createLengths(1, 10)];
    const international = [...createPlaces(1, 1, 2), ...createPlaces(0, 1, 3), ...createPlaces(1, 3, 10)];

    it("uses an order with the same number of episodes", () => {
        const order = pickEpisodeOrder(
            files,
            keepNumbers(files),
            [createOrder("Japan", createPlaces(1, 1, 10)), createOrder("International", international)],
            lengths,
        );
        expect(order).toMatchObject({ name: "International", isContinuous: true });
        expect(order && placeInOrder({ season: null, episodes: [3] }, order)).toEqual([{ season: 0, episode: 1 }]);
        expect(order && placeInOrder({ season: null, episodes: [13] }, order)).toEqual([{ season: 1, episode: 10 }]);
    });

    it("uses the order that most entries agree on, and none if they contradict each other", () => {
        const other = createOrder("Other", [...createPlaces(0, 1, 3), ...createPlaces(1, 1, 10)]);
        const orders = [other, createOrder("International", international)];
        expect(pickEpisodeOrder(files, keepNumbers(files), orders, lengths)).toBeNull();
        expect(pickEpisodeOrder(files, keepNumbers(files), [...orders, createOrder("DVD", international)], lengths)?.name).toBe("International");
    });

    it("keeps the previous order if a new one is equally good", () => {
        const other = createOrder("Other", [...createPlaces(0, 1, 3), ...createPlaces(1, 1, 10)]);
        const orders = [other, createOrder("International", international)];
        const previous = { ...orders[1], isContinuous: true };
        expect(pickEpisodeOrder(files, keepNumbers(files), orders, lengths, previous)?.name).toBe("International");
    });

    it("never turns a later season with unknown episodes into the first one", () => {
        const seasonFiles = createFiles(2, 1, 12);
        const known = [...createLengths(1, 12), ...createLengths(2, 10)];
        const orders = createContinuousOrders(seasonFiles, known, []);
        expect(orders).toHaveLength(1);
        expect(pickEpisodeOrder(seasonFiles, keepNumbers(seasonFiles), orders, known)).toBeNull();
    });

    it("counts an order with a single season only once", () => {
        const seasonFiles = createFiles(1, 1, 13);
        const places = keepNumbers(seasonFiles);
        const single = createOrder("International", international);
        const createOther = (name: string) => createOrder(name, [...createPlaces(0, 1, 3), ...createPlaces(1, 1, 10)], createPlaces(0, 1, 2));
        expect(pickEpisodeOrder(seasonFiles, places, [single, createOther("Other")], lengths)).toBeNull();
        expect(pickEpisodeOrder(seasonFiles, places, [single, createOther("Other"), createOther("DVD")], lengths)?.name).toBe("Other");
    });

    it("finds seasons with other numbers by the length of their episodes", () => {
        // The metadata source has a season in between that the files don't count
        const seasonFiles = [...createFiles(1, 1, 5), ...createFiles(2, 1, 1, 49), ...createFiles(2, 2, 3), ...createFiles(2, 4, 4, 52)];
        const seasonLengths = [...createLengths(1, 5), ...createLengths(2, 7), ...createLengths(3, 4)].map((length) =>
            length.season === 3 && [1, 4].includes(length.episode) ? { ...length, runtimeMinutes: 50 } : length,
        );
        const order = pickEpisodeOrder(
            seasonFiles,
            keepNumbers(seasonFiles),
            [createOrder("Without recap", createPlaces(1, 1, 5), createPlaces(3, 1, 4))],
            seasonLengths,
        );
        expect(order).toMatchObject({ name: "Without recap", isContinuous: false });
        expect(order && placeInOrder({ season: 2, episodes: [1] }, order)).toEqual([{ season: 3, episode: 1 }]);
    });

    it("changes nothing for incomplete files or a single wrong one", () => {
        const incomplete = createFiles(null, 1, 12);
        expect(pickEpisodeOrder(incomplete, keepNumbers(incomplete), [createOrder("International", international)], lengths)).toBeNull();
        const almostFitting = createFiles(null, 1, 11);
        const order = createOrder("With special", [...createPlaces(0, 1, 1), ...createPlaces(1, 1, 10)]);
        expect(pickEpisodeOrder(almostFitting, keepNumbers(almostFitting), [order], lengths)).toBeNull();
    });

    it("keeps the previous order if the last file is gone", () => {
        const order = pickEpisodeOrder(files, keepNumbers(files), [createOrder("International", international)], lengths);
        const remaining = files.slice(0, -1);
        expect(pickEpisodeOrder(remaining, keepNumbers(remaining), [createOrder("International", international)], lengths, order)).toEqual(order);
    });
});

describe("createContinuousOrders", () => {
    // Episode 2x3 has both parts
    const lengths = [...createLengths(1, 5), ...createLengths(2, 5), ...createLengths(3, 5)].map((length) =>
        length.season === 2 && length.episode === 3 ? { ...length, runtimeMinutes: 46 } : length,
    );

    it("counts long episodes twice", () => {
        const files = [...createFiles(1, 1, 5), ...createFiles(2, 6, 11)];
        const order = pickEpisodeOrder(files, keepNumbers(files), createContinuousOrders(files, lengths, []), lengths);
        const places = files.slice(7).map((file) => order && placeInOrder(file, order)?.at(0)?.episode);
        expect(places).toEqual([3, 3, 4, 5]);
    });

    it("returns the same order only once", () => {
        expect(createContinuousOrders(createFiles(1, 1, 5), lengths, [])).toHaveLength(1);
    });

    it("ignores the last episodes if they have been assigned manually", () => {
        const files = [...createFiles(1, 1, 5), ...createFiles(2, 6, 10)];
        expect(createContinuousOrders(files, lengths, [{ season: 2, episode: 5 }])).toHaveLength(1);
        expect(createContinuousOrders(createFiles(1, 1, 9), lengths, [])).toHaveLength(0);
    });
});

describe("placeOutsideOrder", () => {
    const order = { ...createOrder("DVD", createPlaces(1, 1, 10), createPlaces(3, 1, 10)), isContinuous: false };
    const counts = [1, 2, 3].map((season) => ({ season, episodes: 10 }));

    it("does not use the episodes of other files", () => {
        expect(placeOutsideOrder(createPlaces(3, 1, 1), order, counts)).toEqual([{ season: 3, episode: 11 }]);
    });

    it("keeps episodes that the order does not use", () => {
        expect(placeOutsideOrder(createPlaces(4, 1, 1), order, counts)).toEqual([{ season: 4, episode: 1 }]);
    });
});
