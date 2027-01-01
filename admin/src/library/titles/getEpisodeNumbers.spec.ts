import { describe, expect, it } from "vitest";

import { getEpisodeNumbers } from "./getEpisodeNumbers";

describe("getEpisodeNumbers", () => {
    it("shortens consecutive numbers", () => {
        expect(getEpisodeNumbers([{ number: 1 }])).toBe("1");
        expect(getEpisodeNumbers([{ number: 1 }, { number: 2 }, { number: 3 }])).toBe("1–3");
        expect(getEpisodeNumbers([{ number: 1 }, { number: 3 }])).toBe("1, 3");
    });
});
