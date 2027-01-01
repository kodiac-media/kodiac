import { describe, expect, it } from "vitest";

import { haveSharedFolder } from "./library.service";

describe("haveSharedFolder", () => {
    it.each([
        [["series"], ["movies", "series"], true],
        [["series/kids"], ["series"], true],
        [["series"], ["series/kids"], true],
        [["series"], ["series-old"], false],
        [["series"], ["movies"], false],
    ])("compares %j with %j", (folders, otherFolders, expected) => {
        expect(haveSharedFolder(folders, otherFolders)).toBe(expected);
    });
});
