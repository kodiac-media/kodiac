import { describe, expect, it } from "vitest";

import { isMostlyWhite } from "./isWhiteLogo";

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const RED = [200, 20, 20, 255];
const YELLOW = [255, 200, 0, 255];
const PURPLE = [90, 15, 120, 255];
const TRANSPARENT = [255, 255, 255, 0];

const repeat = (pixel: number[], count: number) => Array.from({ length: count }, () => pixel).flat();

describe("isMostlyWhite", () => {
    it("ignores transparent pixels", () => {
        expect(isMostlyWhite([...repeat(TRANSPARENT, 90), ...repeat(WHITE, 10)])).toBe(true);
        expect(isMostlyWhite([...repeat(TRANSPARENT, 90), ...repeat(BLACK, 10)])).toBe(false);
        expect(isMostlyWhite(repeat(TRANSPARENT, 10))).toBe(false);
    });

    it("keeps white text on a dark area", () => {
        expect(isMostlyWhite([...repeat(BLACK, 70), ...repeat(WHITE, 30)])).toBe(false);
    });

    it("finds white text with a black outline", () => {
        expect(isMostlyWhite([...repeat(WHITE, 70), ...repeat(BLACK, 30)])).toBe(true);
    });

    it("keeps colored logos, also when they are bright or contain white", () => {
        expect(isMostlyWhite(repeat(RED, 10))).toBe(false);
        expect(isMostlyWhite([...repeat(YELLOW, 60), ...repeat(PURPLE, 30), ...repeat(WHITE, 10)])).toBe(false);
        expect(isMostlyWhite([...repeat(WHITE, 70), ...repeat(RED, 30)])).toBe(false);
    });
});
