import { describe, expect, it } from "vitest";

import { getSeasonSize, getSeasonYear } from "./seasonSummary";

describe("getSeasonYear", () => {
    it("takes the first episode with a date", () => {
        expect(getSeasonYear([{ airDate: null }, { airDate: "2012-01-11" }, { airDate: "2013-01-01" }])).toBe("2012");
        expect(getSeasonYear([{ airDate: null }])).toBeUndefined();
    });
});

describe("getSeasonSize", () => {
    it("counts a file with several episodes once", () => {
        const double = { id: "a", size: 10 };
        expect(getSeasonSize([{ files: [double] }, { files: [double] }, { files: [{ id: "b", size: 5 }] }])).toBe(15);
    });
});
