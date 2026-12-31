import { describe, expect, it } from "vitest";

import { getPlayableDefaultSubtitleIndex, getPlayableSubtitles } from "./subtitles";

type File = Parameters<typeof getPlayableSubtitles>[0];

const subtitle = (index: number, codec: string, language: string, values: Partial<File["subtitleStreams"][number]> = {}) => ({
    index,
    codec,
    language,
    isDefault: false,
    isForced: false,
    ...values,
});

const file = (subtitleStreams: File["subtitleStreams"], trackSettings: File["trackSettings"] = {}): File => ({
    audioStreams: [],
    subtitleStreams,
    trackSettings,
});

describe("subtitles", () => {
    it("leaves out images and hidden tracks", () => {
        const streams = [subtitle(1, "subrip", "eng"), subtitle(2, "hdmv_pgs_subtitle", "eng"), subtitle(3, "ass", "ger")];

        expect(getPlayableSubtitles(file(streams, { hidden: [3] })).map(({ index }) => index)).toEqual([1]);
    });

    it("replaces images with a text in the same language", () => {
        const image = subtitle(1, "hdmv_pgs_subtitle", "ger", { isDefault: true });

        expect(getPlayableDefaultSubtitleIndex(file([image, subtitle(2, "subrip", "eng"), subtitle(3, "subrip", "ger")]))).toBe(3);
        expect(getPlayableDefaultSubtitleIndex(file([image, subtitle(2, "subrip", "ger", { isForced: true })]))).toBeUndefined();
    });

    it("shows no subtitles without a default track", () => {
        expect(getPlayableDefaultSubtitleIndex(file([subtitle(1, "subrip", "eng")]))).toBeUndefined();
        expect(getPlayableDefaultSubtitleIndex(file([subtitle(1, "subrip", "eng", { isDefault: true })]))).toBe(1);
    });
});
