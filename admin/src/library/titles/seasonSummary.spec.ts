import { describe, expect, it } from "vitest";

import { countQualities, getSeasonSize, getTotalRuntime } from "./seasonSummary";

describe("getSeasonSize", () => {
    it("counts a file with several episodes once", () => {
        const double = { id: "a", size: 10 };
        expect(getSeasonSize([{ files: [double] }, { files: [double] }, { files: [{ id: "b", size: 5 }] }])).toBe(15);
    });
});

describe("getTotalRuntime", () => {
    it("leaves out missing episodes and unknown lengths", () => {
        const files = [{}];
        expect(
            getTotalRuntime([
                { fileRuntimeMinutes: 48, files },
                { fileRuntimeMinutes: null, files },
                { fileRuntimeMinutes: 50, files: [] },
                { fileRuntimeMinutes: 52, files },
            ]),
        ).toBe(100);
    });
});

describe("countQualities", () => {
    it("starts with the best quality", () => {
        expect(countQualities([{ quality: "fullHd" }, { quality: "uhd" }, { quality: null }, { quality: "fullHd" }])).toEqual([
            { quality: "uhd", count: 1 },
            { quality: "fullHd", count: 2 },
        ]);
    });
});
