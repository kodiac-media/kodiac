import type { TitleSelectionBlockData } from "@src/blocks.generated";
import { describe, expect, it } from "vitest";

import { getTitleSelectionVariables, sortBySelection } from "./titleSelection";

const selection: TitleSelectionBlockData = { source: "newest", titleIds: [], count: 6 };

describe("getTitleSelectionVariables", () => {
    it("loads the newest titles of a library and genre", () => {
        expect(getTitleSelectionVariables({ ...selection, libraryId: "movies", genre: "crime" })).toEqual({
            filter: { library: { equal: "movies" } },
            genres: ["crime"],
            limit: 6,
            sort: [{ field: "createdAt", direction: "DESC" }],
        });
    });

    it("separates anime from movies and series", () => {
        expect(getTitleSelectionVariables({ ...selection, kind: "anime" })).toMatchObject({ filter: {}, isAnime: true });
        expect(getTitleSelectionVariables({ ...selection, kind: "series" })).toMatchObject({ filter: { type: { equal: "series" } }, isAnime: false });
        expect(getTitleSelectionVariables(selection)?.isAnime).toBeUndefined();
    });

    it("keeps random titles for a day unless they should change on every visit", () => {
        const getSort = (randomChange?: TitleSelectionBlockData["randomChange"]) =>
            getTitleSelectionVariables({ ...selection, source: "random", randomChange })?.sort;
        expect(getSort()).toEqual([{ field: "randomOfDay", direction: "ASC" }]);
        expect(getSort("daily")).toEqual([{ field: "randomOfDay", direction: "ASC" }]);
        expect(getSort("everyVisit")).toEqual([{ field: "random", direction: "ASC" }]);
    });

    it("ignores the other settings for chosen titles", () => {
        expect(getTitleSelectionVariables({ ...selection, source: "manual", titleIds: ["b", "a"], libraryId: "movies", count: 1 })).toEqual({
            filter: { id: { isAnyOf: ["b", "a"] } },
            limit: 2,
        });
    });

    it("loads nothing if no title is chosen", () => {
        expect(getTitleSelectionVariables({ ...selection, source: "manual" })).toBeNull();
    });
});

describe("sortBySelection", () => {
    const titles = [{ id: "a" }, { id: "b" }];

    it("keeps the chosen order and skips deleted titles", () => {
        expect(sortBySelection(titles, { ...selection, source: "manual", titleIds: ["deleted", "b", "a"] })).toEqual([{ id: "b" }, { id: "a" }]);
    });

    it("keeps the order of automatic selections", () => {
        expect(sortBySelection(titles, selection)).toEqual(titles);
    });
});
