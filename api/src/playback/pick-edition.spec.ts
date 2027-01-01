import { describe, expect, it } from "vitest";

import { pickEdition, pickState } from "./pick-edition";

const editions = ["", "Extended Edition"];
const extended = { edition: "Extended Edition" };
const uncut = { edition: "Uncut" };

describe("pickEdition", () => {
    it("prefers the requested edition, then the last watched one, then the normal one", () => {
        expect(pickEdition(editions, [extended], "")).toBe("");
        expect(pickEdition(editions, [extended])).toBe("Extended Edition");
        expect(pickEdition(editions, [])).toBe("");
    });

    it("ignores editions without a file", () => {
        expect(pickEdition(editions, [uncut, extended], "Uncut")).toBe("Extended Edition");
        expect(pickEdition(["Extended Edition"], [uncut])).toBe("Extended Edition");
    });
});

describe("pickState", () => {
    it("does not use the progress of another edition", () => {
        expect(pickState([uncut, extended], "Extended Edition", editions)).toBe(extended);
        expect(pickState([uncut], "Extended Edition", editions)).toBeUndefined();
    });

    it("keeps the progress of the only edition when its name changes", () => {
        expect(pickState([uncut], "Extended Edition", ["Extended Edition"])).toBe(uncut);
    });
});
