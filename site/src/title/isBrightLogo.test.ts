import { describe, expect, it } from "vitest";

import { isMostlyBright } from "./isBrightLogo";

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const RED = [200, 20, 20, 255];
const TRANSPARENT = [255, 255, 255, 0];

const repeat = (pixel: number[], count: number) => Array.from({ length: count }, () => pixel).flat();

describe("isMostlyBright", () => {
    it("ignores transparent pixels", () => {
        expect(isMostlyBright([...repeat(TRANSPARENT, 90), ...repeat(WHITE, 10)])).toBe(true);
        expect(isMostlyBright([...repeat(TRANSPARENT, 90), ...repeat(BLACK, 10)])).toBe(false);
        expect(isMostlyBright(repeat(TRANSPARENT, 10))).toBe(false);
    });

    it("keeps white text on a dark area", () => {
        expect(isMostlyBright([...repeat(BLACK, 70), ...repeat(WHITE, 30)])).toBe(false);
    });

    it("finds a white word next to a colored one", () => {
        expect(isMostlyBright([...repeat(RED, 70), ...repeat(WHITE, 30)])).toBe(true);
    });

    it("keeps colored logos", () => {
        expect(isMostlyBright(repeat(RED, 10))).toBe(false);
    });
});
