import { describe, expect, it } from "vitest";

import { getRatingIcon } from "./getRatingIcon";

describe("getRatingIcon", () => {
    it("shows another icon for bad ratings of Rotten Tomatoes", () => {
        expect(getRatingIcon({ source: "rottenTomatoes", value: 60, scale: 100 }).name).toBe("tomato");
        expect(getRatingIcon({ source: "rottenTomatoes", value: 59, scale: 100 }).name).toBe("tomato-splat");
        expect(getRatingIcon({ source: "rottenTomatoesAudience", value: 60, scale: 100 }).name).toBe("popcorn");
        expect(getRatingIcon({ source: "rottenTomatoesAudience", value: 59, scale: 100 }).name).toBe("popcorn-tipped");
    });

    it("shows good, mixed and bad ratings of Metacritic in different colors", () => {
        const colors = [61, 60, 40, 39].map((value) => getRatingIcon({ source: "metacritic", value, scale: 100 }).color);
        expect(colors[1]).toBe(colors[2]);
        expect(new Set(colors).size).toBe(3);
    });
});
