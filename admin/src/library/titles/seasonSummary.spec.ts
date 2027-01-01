import { describe, expect, it } from "vitest";

import { getSeasonSize } from "./seasonSummary";

describe("getSeasonSize", () => {
    it("counts a file with several episodes once", () => {
        const double = { id: "a", size: 10 };
        expect(getSeasonSize([{ files: [double] }, { files: [double] }, { files: [{ id: "b", size: 5 }] }])).toBe(15);
    });
});
