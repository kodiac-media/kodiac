import { describe, expect, it } from "vitest";

import { sortImages } from "./sortImages";

describe("sortImages", () => {
    const images = ["ja", "en", null, "de", "en"].map((language, index) => ({ language, index }));
    const getOrder = (type: "poster" | "backdrop" | "thumbnail" | "logo") => sortImages(images, type, "de").map(({ index }) => index);

    it("shows posters in the displayed language first", () => {
        expect(getOrder("poster")).toEqual([3, 1, 4, 2, 0]);
    });

    it("shows thumbnails and logos in the displayed language first", () => {
        expect(getOrder("thumbnail")).toEqual([3, 1, 4, 2, 0]);
        expect(getOrder("logo")).toEqual([3, 1, 4, 2, 0]);
    });

    it("shows backgrounds without text first", () => {
        expect(getOrder("backdrop")).toEqual([2, 3, 1, 4, 0]);
    });
});
