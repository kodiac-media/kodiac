import { describe, expect, it } from "vitest";

import { getNumberRanges } from "./getNumberRanges";

describe("getNumberRanges", () => {
    it("shortens consecutive numbers", () => {
        expect(getNumberRanges([1])).toBe("1");
        expect(getNumberRanges([6, 1, 4, 5])).toBe("1, 4–6");
        expect(getNumberRanges([1, 2, 2, 3])).toBe("1–3");
    });
});
