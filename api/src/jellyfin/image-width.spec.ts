import { describe, expect, it } from "vitest";

import { getImageWidth } from "./image-width";

describe("getImageWidth", () => {
    it("takes the next larger width", () => {
        expect(getImageWidth({ maxWidth: "300" }, 1)).toBe(320);
        expect(getImageWidth({ fillwidth: "320" }, 1)).toBe(320);
        expect(getImageWidth({ maxWidth: "99999" }, 1)).toBe(3840);
    });

    it("calculates the width from the height", () => {
        expect(getImageWidth({ maxHeight: "600" }, 2 / 3)).toBe(640);
        expect(getImageWidth({ maxWidth: "1000", maxHeight: "150" }, 2 / 3)).toBe(128);
    });

    it("has a default", () => {
        expect(getImageWidth({}, 1)).toBe(1920);
        expect(getImageWidth({ maxWidth: "0" }, 1)).toBe(1920);
    });
});
