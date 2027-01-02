import { describe, expect, it } from "vitest";

import { getKindOfPixels } from "./getLogoKind";

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const RED = [200, 20, 20, 255];
const YELLOW = [255, 200, 0, 255];
const PURPLE = [90, 15, 120, 255];
const TRANSPARENT = [255, 255, 255, 0];

const repeat = (pixel: number[], count: number) => Array.from({ length: count }, () => pixel).flat();

describe("getKindOfPixels", () => {
    it("ignores transparent pixels", () => {
        expect(getKindOfPixels([...repeat(TRANSPARENT, 90), ...repeat(WHITE, 10)])).toBe("white");
        expect(getKindOfPixels([...repeat(TRANSPARENT, 90), ...repeat(BLACK, 10)])).toBe("black");
        expect(getKindOfPixels(repeat(TRANSPARENT, 10))).toBe("readable");
    });

    it("finds white text with a black outline, but not on a black area", () => {
        expect(getKindOfPixels([...repeat(WHITE, 70), ...repeat(BLACK, 30)])).toBe("white");
        expect(getKindOfPixels([...repeat(WHITE, 30), ...repeat(BLACK, 70)])).toBe("readable");
    });

    it("finds black text with a small white detail", () => {
        expect(getKindOfPixels([...repeat(BLACK, 95), ...repeat(WHITE, 5)])).toBe("black");
    });

    it("finds a white word next to a colored one", () => {
        expect(getKindOfPixels([...repeat(RED, 70), ...repeat(WHITE, 30)])).toBe("partlyWhite");
    });

    it("keeps colored logos, also with an outline or white text on a dark area", () => {
        expect(getKindOfPixels(repeat(RED, 10))).toBe("readable");
        expect(getKindOfPixels([...repeat(YELLOW, 60), ...repeat(BLACK, 40)])).toBe("readable");
        expect(getKindOfPixels([...repeat(YELLOW, 60), ...repeat(PURPLE, 30), ...repeat(WHITE, 10)])).toBe("readable");
        expect(getKindOfPixels([...repeat(RED, 40), ...repeat(BLACK, 30), ...repeat(WHITE, 30)])).toBe("readable");
    });
});
