import { describe, expect, it } from "vitest";

import { fromJellyfinId, toJellyfinId } from "./ids";

describe("IDs", () => {
    const id = "0e43b8d1-bbe5-4966-967f-d09e654d9e54";

    it("accepts both spellings", () => {
        expect(toJellyfinId(id)).toBe("0e43b8d1bbe54966967fd09e654d9e54");
        expect(fromJellyfinId("0E43B8D1BBE54966967FD09E654D9E54")).toBe(id);
        expect(fromJellyfinId(id)).toBe(id);
    });

    it("rejects everything else", () => {
        expect(fromJellyfinId("1")).toBeNull();
        expect(fromJellyfinId("../0e43b8d1bbe54966967fd09e654d9e5")).toBeNull();
    });
});
