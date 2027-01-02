import { describe, expect, it } from "vitest";

import { sortBySimilarity } from "./sort-by-similarity";

describe("sortBySimilarity", () => {
    it("prefers titles with the same genres and otherwise keeps the order", () => {
        const titles = [
            { id: "one of many", genres: ["drama", "crime", "war"] },
            { id: "one", genres: ["drama"] },
            { id: "both", genres: ["comedy", "drama"] },
            { id: "other one", genres: ["comedy"] },
        ];
        expect(sortBySimilarity(titles, { genres: ["drama", "comedy"] }).map(({ id }) => id)).toEqual(["both", "one", "other one", "one of many"]);
    });
});
