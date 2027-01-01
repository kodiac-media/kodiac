import { describe, expect, it } from "vitest";

import { TitleType } from "../entities/library.enums";
import { createBatches } from "./create-batches";

const create = (imdbId: string, type: TitleType, isNew: boolean) => ({ imdbId, type, isNew, name: imdbId });

describe("createBatches", () => {
    it("separates types and puts new titles first", () => {
        const batches = createBatches(
            [
                create("new1", TitleType.movie, true),
                create("new2", TitleType.series, true),
                create("new3", TitleType.movie, true),
                create("new4", TitleType.movie, true),
                create("old1", TitleType.series, false),
                create("old2", TitleType.movie, false),
            ],
            2,
        );
        expect(batches.map(({ type, titles }) => [type, ...titles.map(({ imdbId }) => imdbId)])).toEqual([
            ["movie", "new1", "new3"],
            ["series", "new2"],
            ["movie", "new4"],
            ["series", "old1"],
            ["movie", "old2"],
        ]);
    });

    it("returns nothing without titles", () => {
        expect(createBatches([], 2)).toEqual([]);
    });
});
