import { createSitePath } from "@src/util/createSitePath";
import { describe, expect, it } from "vitest";

describe("createSitePath", () => {
    it("prefixes the path with the language", () => {
        expect(createSitePath({ path: "/news", language: "en" })).toBe("/en/news");
    });

    it("throws when the path doesn't start with a slash", () => {
        expect(() => createSitePath({ path: "news", language: "en" })).toThrow("Path must start with a `/`.");
    });
});
