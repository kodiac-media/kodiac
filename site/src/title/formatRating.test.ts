import { createIntl } from "react-intl";
import { describe, expect, it } from "vitest";

import { formatRating } from "./formatRating";

const en = createIntl({ locale: "en" });
const de = createIntl({ locale: "de" });

describe("formatRating", () => {
    it("rounds small scales to one digit", () => {
        expect(formatRating(en, { source: "tmdb", value: 8.214, scale: 10 })).toEqual({ value: "8.2", scale: "10" });
        expect(formatRating(de, { source: "letterboxd", value: 4, scale: 5 })).toEqual({ value: "4,0", scale: "5" });
    });

    it("shows a scale of 100 without digits", () => {
        expect(formatRating(en, { source: "metacritic", value: 73, scale: 100 })).toEqual({ value: "73", scale: "100" });
    });

    it("shows percentages without a scale", () => {
        expect(formatRating(en, { source: "rottenTomatoes", value: 83, scale: 100 })).toEqual({ value: "83%" });
        expect(formatRating(de, { source: "trakt", value: 85, scale: 100 })).toEqual({ value: "85\u00a0%" });
    });
});
