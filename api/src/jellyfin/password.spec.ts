import { describe, expect, it } from "vitest";

import { hashPassword, isPasswordCorrect } from "./password";

describe("password", () => {
    it("accepts only the same password", async () => {
        const hash = await hashPassword("correct horse");

        expect(hash).not.toContain("correct");
        expect(await isPasswordCorrect("correct horse", hash)).toBe(true);
        expect(await isPasswordCorrect("correct horsE", hash)).toBe(false);
        expect(await isPasswordCorrect("", hash)).toBe(false);
    });

    it("uses a different salt for every hash", async () => {
        expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
    });

    it("accepts the same character in another Unicode form", async () => {
        expect(await isPasswordCorrect("u\u0308ber", await hashPassword("\u00fcber"))).toBe(true);
    });

    it("rejects an unknown format", async () => {
        expect(await isPasswordCorrect("password", "password")).toBe(false);
    });
});
