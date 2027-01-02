import { describe, expect, it } from "vitest";

import { highlightMatches } from "./highlightMatches";

const mark = (name: string, search: string) =>
    highlightMatches(name, search)
        .map(({ text, isMatch }) => (isMatch ? `[${text}]` : text))
        .join("");

describe("highlightMatches", () => {
    it("marks every word of the search", () => {
        expect(mark("The Dark Knight", "kni dark")).toBe("The [Dark] [Kni]ght");
    });

    it("ignores accents, punctuation and spaces", () => {
        expect(mark("Pokémon", "POKEM")).toBe("[Pokém]on");
        expect(mark("Spider-Man", "spiderm")).toBe("[Spider-M]an");
        expect(mark("Spider Man", "spiderman")).toBe("[Spider Man]");
    });

    it("prefers the start of a word", () => {
        expect(mark("Madman Man", "man")).toBe("Madman [Man]");
        expect(mark("Madman", "man")).toBe("Mad[man]");
    });

    it("marks nothing if only another name of the title fits", () => {
        expect(mark("Spirited Away", "chihiro")).toBe("Spirited Away");
        expect(mark("Dark", "")).toBe("Dark");
        expect(mark("Dark", "?!")).toBe("Dark");
    });
});
