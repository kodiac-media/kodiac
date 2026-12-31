import { formatTime } from "@src/util/formatTime";
import { describe, expect, it } from "vitest";

describe("formatTime", () => {
    it.each([
        [0, "0:00"],
        [65.9, "1:05"],
        [600, "10:00"],
        [3845, "1:04:05"],
        [-1, "0:00"],
    ])("formats %d seconds as %s", (seconds, expected) => {
        expect(formatTime(seconds)).toBe(expected);
    });
});
