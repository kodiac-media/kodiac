import { describe, expect, it } from "vitest";

import { findLibraries } from "./find-libraries";

describe("findLibraries", () => {
    it("finds the folders by their name", () => {
        expect(findLibraries(["Anime", "Downloads", "Movies", "Serien"])).toEqual([
            { name: "Filme", type: "movies", folders: ["Movies"] },
            { name: "Serien", type: "series", folders: ["Serien"] },
            { name: "Anime", type: "anime", folders: ["Anime"] },
            { name: "Gemischt", type: "mixed", folders: ["Movies", "Serien"] },
        ]);
    });

    it("leaves out libraries without a folder", () => {
        expect(findLibraries(["Downloads"])).toEqual([]);
    });
});
