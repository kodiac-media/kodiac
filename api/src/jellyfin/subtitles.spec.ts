import { describe, expect, it } from "vitest";

import { getRanges, joinSubtitles } from "./subtitles";

describe("joinSubtitles", () => {
    it("keeps one header and every cue once", () => {
        const border = "00:10.000 --> 00:12.000\nBorder";
        const parts = [`WEBVTT\n\n00:01.000 --> 00:02.000\nFirst\nline\n\n${border}\n`, `WEBVTT\n\n${border}\n\n00:13.000 --> 00:14.000\nLast\n`];
        expect(joinSubtitles(parts)).toBe(`WEBVTT\n\n00:01.000 --> 00:02.000\nFirst\nline\n\n${border}\n\n00:13.000 --> 00:14.000\nLast\n`);
    });

    it("returns an empty file without cues", () => {
        expect(joinSubtitles(["WEBVTT\n"])).toBe("WEBVTT\n");
    });
});

describe("getRanges", () => {
    it("covers the whole duration", () => {
        expect(getRanges(25, 10)).toEqual([
            { from: 0, to: 10 },
            { from: 10, to: 20 },
            { from: 20, to: 25 },
        ]);
    });
});
