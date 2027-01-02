import { describe, expect, it } from "vitest";

import { getFileSize } from "./get-file-size";

describe("getFileSize", () => {
    it("adds up all files of an episode", () => {
        const files = [
            { id: "hd", size: 100 },
            { id: "uhd", size: 400 },
        ];
        expect(getFileSize([{ files }, { files: [{ id: "next", size: 50 }] }])).toBe(550);
    });

    it("counts a file with several episodes once", () => {
        const files = [{ id: "double", size: 100 }];
        expect(getFileSize([{ files }, { files }])).toBe(100);
    });

    it("is 0 without files", () => {
        expect(getFileSize([{ files: [] }])).toBe(0);
    });
});
