import { describe, expect, it } from "vitest";

import { isMissing } from "./missing-episodes";

const now = new Date("2026-06-15T12:00:00Z");

describe("isMissing", () => {
    it("is missing without a file after it aired", () => {
        expect(isMissing({ airDate: "2026-06-15", files: [] }, now)).toBe(true);
    });

    it("is not missing with a file, before it airs or without a date", () => {
        expect(isMissing({ airDate: "2012-01-11", files: [{}] }, now)).toBe(false);
        expect(isMissing({ airDate: "2026-06-16", files: [] }, now)).toBe(false);
        expect(isMissing({ airDate: null, files: [] }, now)).toBe(false);
    });
});
