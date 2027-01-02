import { describe, expect, it } from "vitest";

import { TitleType } from "../entities/library.enums";
import { readMetadataId } from "./read-metadata-id";

describe("readMetadataId", () => {
    it.each([
        ["1429", { id: "1429" }],
        [" tmdb:1429 ", { id: "1429" }],
        ["tmdbid-1429", { id: "1429" }],
        ["https://www.themoviedb.org/tv/1429-attack-on-titan?language=de", { id: "1429", type: TitleType.series }],
        ["https://www.themoviedb.org/movie/372058", { id: "372058", type: TitleType.movie }],
        ["Apollo 13", null],
        ["", null],
    ])("reads %s", (text, expected) => {
        expect(readMetadataId(text)).toEqual(expected);
    });
});
