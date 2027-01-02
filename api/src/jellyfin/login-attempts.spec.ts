import { describe, expect, it } from "vitest";

import { LoginAttempts } from "./login-attempts";

const MINUTE = 60 * 1000;

describe("LoginAttempts", () => {
    it("blocks after 10 attempts until the first ones are 15 minutes old", () => {
        const attempts = new LoginAttempts();
        const results = Array.from({ length: 11 }, () => attempts.start(MINUTE));

        expect(results).toEqual([...Array.from({ length: 10 }, () => true), false]);
        expect(attempts.start(15 * MINUTE)).toBe(false);
        expect(attempts.start(16 * MINUTE)).toBe(true);
    });

    it("starts again after a successful login", () => {
        const attempts = new LoginAttempts();
        Array.from({ length: 10 }, () => attempts.start(0));
        attempts.reset();

        expect(attempts.start(0)).toBe(true);
    });
});
