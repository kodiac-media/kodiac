import { describe, expect, it } from "vitest";

import { getLanguageName, normalizeLanguages } from "./streamLanguages";

describe("normalizeLanguages", () => {
    it("merges different codes of the same language and keeps the order", () => {
        expect(normalizeLanguages(["jpn", "ger", "deu", "de", "eng"])).toEqual(["ja", "de", "en"]);
    });

    it("leaves out undefined languages and keeps invalid codes", () => {
        expect(normalizeLanguages(["und", "not a code"])).toEqual(["not a code"]);
    });
});

describe("getLanguageName", () => {
    it("translates the code and falls back to it", () => {
        expect(getLanguageName("ja", "de")).toBe("Japanisch");
        expect(getLanguageName("not a code", "de")).toBe("not a code");
    });
});
