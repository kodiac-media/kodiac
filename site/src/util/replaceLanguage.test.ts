import { replaceLanguage } from "@src/util/replaceLanguage";
import { describe, expect, it } from "vitest";

describe("replaceLanguage", () => {
    it("keeps the rest of the path", () => {
        expect(replaceLanguage("/en/title/en", "de")).toBe("/de/title/en");
    });

    it("works on the home page", () => {
        expect(replaceLanguage("/en", "de")).toBe("/de");
    });
});
