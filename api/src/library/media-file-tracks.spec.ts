import { beforeEach, describe, expect, it } from "vitest";

import { getDefaultAudioIndex, getDefaultSubtitleIndex, hasSameTracks, isTrackHidden, setDefaultTrack, setTrackHidden } from "./media-file-tracks";

type File = Parameters<typeof getDefaultAudioIndex>[0];

describe("media file tracks", () => {
    let file: File;

    beforeEach(() => {
        file = {
            audioStreams: [
                { index: 1, codec: "aac", channels: 2, language: "eng", isDefault: true },
                { index: 2, codec: "aac", channels: 2, language: "ger", isDefault: true },
            ],
            subtitleStreams: [
                { index: 3, codec: "subrip", language: "eng", isDefault: true, isForced: false },
                { index: 4, codec: "subrip", language: "ger", isDefault: false, isForced: false },
            ],
            trackSettings: {},
        };
    });

    it("uses the first default track of the file", () => {
        expect(getDefaultAudioIndex(file)).toBe(1);
        expect(getDefaultSubtitleIndex(file)).toBe(3);
    });

    it("uses the chosen default tracks", () => {
        expect(setDefaultTrack(file, 2)).toBe(true);
        expect(setDefaultTrack(file, 4)).toBe(true);

        expect(getDefaultAudioIndex(file)).toBe(2);
        expect(getDefaultSubtitleIndex(file)).toBe(4);
        expect(setDefaultTrack(file, 0)).toBe(false);
    });

    it("can show no subtitles by default", () => {
        file.trackSettings = { defaultSubtitle: null };

        expect(getDefaultSubtitleIndex(file)).toBeUndefined();
    });

    it("uses another default track if the default one is hidden", () => {
        setDefaultTrack(file, 2);
        setTrackHidden(file, 2, true);
        setTrackHidden(file, 3, true);

        expect(getDefaultAudioIndex(file)).toBe(1);
        expect(getDefaultSubtitleIndex(file)).toBeUndefined();
    });

    it("never hides all audio tracks", () => {
        expect(setTrackHidden(file, 1, true)).toBe(true);
        expect(setTrackHidden(file, 2, true)).toBe(false);
        expect(isTrackHidden(file, 2)).toBe(false);

        expect(setTrackHidden(file, 1, false)).toBe(true);
        expect(setTrackHidden(file, 2, true)).toBe(true);
    });

    it("shows a hidden track that becomes the default", () => {
        setTrackHidden(file, 2, true);
        setDefaultTrack(file, 2);

        expect(isTrackHidden(file, 2)).toBe(false);
    });

    it("notices changed tracks", () => {
        expect(hasSameTracks(file, structuredClone(file))).toBe(true);
        expect(hasSameTracks(file, { ...file, audioStreams: file.audioStreams.toReversed() })).toBe(false);
    });
});
