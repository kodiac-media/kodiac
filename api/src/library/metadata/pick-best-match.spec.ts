import { describe, expect, it } from "vitest";

import { NotFoundReason } from "../entities/library.enums";
import type { MetadataCandidate } from "./metadata-provider";
import { getNotFoundReason, normalizeName, pickBestMatch } from "./pick-best-match";

function candidate(id: string, name: string, year: number | null, originalName = name): MetadataCandidate {
    return { id, name, originalName, year, overview: null, posterPath: null };
}

describe("normalizeName", () => {
    it("ignores case, accents and punctuation", () => {
        expect(normalizeName("Amélie & Co.")).toBe(normalizeName("amelie and co"));
        expect(normalizeName("Charlotte's Web")).toBe(normalizeName("Charlottes Web"));
        expect(normalizeName("Die Große Stille")).toBe(normalizeName("Die Grosse Stille"));
    });

    it("keeps other scripts", () => {
        expect(normalizeName("君の名は。")).toBe("君の名は");
    });
});

describe("pickBestMatch", () => {
    it("prefers the exact year", () => {
        const candidates = [candidate("1", "Dune", 2020), candidate("2", "Dune", 2021), candidate("3", "Dune", 1984)];

        expect(pickBestMatch(candidates, { name: "Dune", year: 2021 })?.id).toBe("2");
    });

    it("accepts a year that differs by one, but not more", () => {
        const candidates = [candidate("1", "Dune", 1984)];

        expect(pickBestMatch(candidates, { name: "Dune", year: 1985 })?.id).toBe("1");
        expect(pickBestMatch(candidates, { name: "Dune", year: 1990 })).toBeUndefined();
    });

    it("compares the original name", () => {
        expect(pickBestMatch([candidate("1", "The Boat", 1981, "Das Boot")], { name: "Das Boot", year: 1981 })?.id).toBe("1");
    });

    it("accepts another name only for the first result and the exact year", () => {
        const candidates = [candidate("1", "Spirited Away", 2001), candidate("2", "Something Else", 2002)];

        expect(pickBestMatch(candidates, { name: "Sen to Chihiro", year: 2001 })?.id).toBe("1");
        expect(pickBestMatch(candidates, { name: "Sen to Chihiro", year: 2002 })).toBeUndefined();
    });

    it("needs a similar name without a year", () => {
        const candidates = [candidate("1", "Frieren: Beyond Journey's End", 2023), candidate("2", "Other", 2000)];

        expect(pickBestMatch(candidates, { name: "Frieren" })?.id).toBe("1");
        expect(pickBestMatch(candidates, { name: "Holiday" })).toBeUndefined();
        expect(pickBestMatch([], { name: "Frieren" })).toBeUndefined();
    });
});

describe("getNotFoundReason", () => {
    it("tells what differs", () => {
        const candidates = [candidate("1", "Dune", 1984)];

        expect(getNotFoundReason([], { name: "Dune" })).toBe(NotFoundReason.noResults);
        expect(getNotFoundReason(candidates, { name: "Dune" })).toBe(NotFoundReason.differentYear);
        expect(getNotFoundReason(candidates, { name: "Arrakis" })).toBe(NotFoundReason.differentName);
    });
});
