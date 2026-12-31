import { describe, expect, it } from "vitest";

import { parseVtt } from "./parseVtt";

describe("parseVtt", () => {
    it("reads times, texts and positions", () => {
        const vtt = "WEBVTT\n\n00:03.500 --> 00:06.000\n<i>First</i>\nline\n\n01:00:12.000 --> 01:00:13.250 line:0\nSecond\n";

        expect(parseVtt(vtt)).toEqual([
            { start: 3.5, end: 6, text: "<i>First</i>\nline", isAtTop: false },
            { start: 3612, end: 3613.25, text: "Second", isAtTop: true },
        ]);
    });

    it("accepts files without subtitles", () => {
        expect(parseVtt("WEBVTT\n")).toEqual([]);
    });
});
