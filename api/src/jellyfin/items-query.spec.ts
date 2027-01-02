import { SortDirection } from "@dextinity/cms-api";
import { TitleSortField } from "@src/library/dto/title.sort";
import { Genre } from "@src/library/entities/library.enums";
import { describe, expect, it } from "vitest";

import { getGenreItem } from "./genres";
import { parseItemsQuery } from "./items-query";

describe("parseItemsQuery", () => {
    it("reads repeated and separated values, ignoring the case of names", () => {
        expect(parseItemsQuery({ includeItemTypes: ["Movie", "Series"] }).kinds).toEqual(["Movie", "Series"]);
        expect(parseItemsQuery({ IncludeItemTypes: "Movie,Episode" }).kinds).toEqual(["Movie", "Episode"]);
    });

    it("distinguishes unknown types from missing ones", () => {
        expect(parseItemsQuery({ includeItemTypes: "BoxSet" }).kinds).toEqual([]);
        expect(parseItemsQuery({}).kinds).toBeUndefined();
    });

    it("finds genres by name and ID", () => {
        expect(parseItemsQuery({ genres: "Science Fiction|Drama" }).genres).toEqual([Genre.drama, Genre.scienceFiction]);
        expect(parseItemsQuery({ genreIds: getGenreItem(Genre.war).Id }).genres).toEqual([Genre.war]);
        expect(parseItemsQuery({ genres: "Unknown" }).genres).toEqual([]);
    });

    it("sorts by several fields and ignores unknown ones", () => {
        expect(parseItemsQuery({ sortBy: "IsFolder,DateCreated,SortName", sortOrder: "Descending" }).sort).toEqual([
            { field: TitleSortField.createdAt, direction: SortDirection.DESC },
            { field: TitleSortField.sortName, direction: SortDirection.DESC },
        ]);
        expect(parseItemsQuery({}).sort).toEqual([{ field: TitleSortField.sortName, direction: SortDirection.ASC }]);
    });

    it("limits the number of items and ignores wrong numbers", () => {
        expect(parseItemsQuery({ limit: "100000", startIndex: "-5" })).toMatchObject({ limit: 500, offset: 0 });
        expect(parseItemsQuery({ limit: "0" }).limit).toBe(0);
        expect(parseItemsQuery({ limit: "many" }).limit).toBe(100);
    });

    it("marks a wrong parent, so that it does not show everything", () => {
        expect(parseItemsQuery({ parentId: "root" }).parentId).toBeNull();
    });
});
