import { describe, expect, it } from "vitest";

import {
    compareDecisions,
    decidePlayback,
    getSelectableHeights,
    type PlayableFile,
    type PlaybackDevice,
    PlaybackMethod,
    PlaybackProblem,
} from "./decide-playback";

type VideoStream = PlayableFile["videoStreams"][number];
type AudioStream = PlayableFile["audioStreams"][number];

const video = (values: Partial<VideoStream> = {}): VideoStream => ({
    index: 0,
    codec: "h264",
    profile: "High",
    width: 1920,
    height: 1080,
    bitDepth: 8,
    dynamicRange: "sdr",
    ...values,
});
const audio = (values: Partial<AudioStream> = {}): AudioStream => ({ index: 1, codec: "aac", channels: 2, isDefault: true, ...values });

const mp4 = (values: Partial<PlayableFile> = {}): PlayableFile => ({
    path: "Heat.mp4",
    container: "mov,mp4,m4a,3gp,3g2,mj2",
    videoStreams: [video()],
    audioStreams: [audio()],
    ...values,
});
const mkv = (values: Partial<PlayableFile> = {}): PlayableFile => mp4({ path: "Heat.mkv", container: "matroska,webm", ...values });

const h264 = { codec: "h264", profiles: ["Main", "High"], maxBitDepth: 8, maxWidth: 4096, maxHeight: 2304, dolbyVisionProfiles: [] };
const aac = { codec: "aac", maxChannels: 8 };
const browser: PlaybackDevice = {
    files: [{ container: "mp4", video: [h264], audio: [aac] }],
    hls: { video: [h264], audio: [aac] },
    outputChannels: 2,
    canSelectAudioTrack: false,
};

describe("decidePlayback", () => {
    it("plays supported files directly", () => {
        expect(decidePlayback(mp4(), browser).method).toBe(PlaybackMethod.directPlay);
        expect(decidePlayback(mp4({ audioStreams: [] }), browser)).toMatchObject({ method: PlaybackMethod.directPlay, audio: undefined });
    });

    it("changes only the container if the device plays the codecs", () => {
        expect(decidePlayback(mkv(), browser)).toMatchObject({ method: PlaybackMethod.remux, audioMode: "copy" });
        expect(decidePlayback(mkv({ audioStreams: [] }), browser)).toMatchObject({ method: PlaybackMethod.remux, audioMode: undefined });
    });

    it("depends on the device and not on the file alone", () => {
        const tv = { ...browser, files: [{ container: "matroska", video: [h264], audio: [{ codec: "ac3", maxChannels: 6 }] }] };
        const file = mkv({ audioStreams: [audio({ codec: "ac3", channels: 6 })] });

        expect(decidePlayback(file, tv).method).toBe(PlaybackMethod.directPlay);
        expect(decidePlayback(file, browser).method).toBe(PlaybackMethod.convertAudio);
    });

    it("distinguishes WebM from other Matroska files", () => {
        const device = { ...browser, files: [{ container: "webm", video: [h264], audio: [aac] }] };

        expect(decidePlayback(mkv({ path: "Heat.webm" }), device).method).toBe(PlaybackMethod.directPlay);
        expect(decidePlayback(mkv(), device).method).toBe(PlaybackMethod.remux);
    });

    it.each([
        ["ac3", 6, 2, "stereo"],
        ["ac3", 6, 6, "surround"],
        ["dts", 8, 8, "surround"],
        ["ac3", 2, 6, "stereo"],
        ["eac3", 1, 2, "stereo"],
    ])("converts %s with %i channels for %i speakers to %s", (codec, channels, outputChannels, audioMode) => {
        const file = mkv({ audioStreams: [audio({ codec, channels })] });

        expect(decidePlayback(file, { ...browser, outputChannels })).toMatchObject({ method: PlaybackMethod.convertAudio, audioMode });
    });

    it("converts audio with more channels than the device can decode", () => {
        const device = { ...browser, files: [{ container: "mp4", video: [h264], audio: [{ codec: "aac", maxChannels: 2 }] }] };
        const hls = { video: [h264], audio: [{ codec: "aac", maxChannels: 2 }] };

        expect(decidePlayback(mp4({ audioStreams: [audio({ channels: 6 })] }), { ...device, hls })).toMatchObject({
            method: PlaybackMethod.convertAudio,
            audioMode: "stereo",
        });
    });

    describe("with several audio tracks", () => {
        const file = mp4({ audioStreams: [audio({ index: 1 }), audio({ index: 2, isDefault: false }), audio({ index: 3, codec: "dts" })] });

        it("plays the default track directly", () => {
            expect(decidePlayback(file, browser)).toMatchObject({ method: PlaybackMethod.directPlay, audio: { index: 1 } });
        });

        it("remuxes another track if the device cannot select it", () => {
            expect(decidePlayback(file, browser, { audioStreamIndex: 2 })).toMatchObject({ method: PlaybackMethod.remux, audio: { index: 2 } });
            expect(decidePlayback(file, browser, { audioStreamIndex: 3 })).toMatchObject({
                method: PlaybackMethod.convertAudio,
                audio: { index: 3 },
            });
            expect(decidePlayback(file, { ...browser, canSelectAudioTrack: true }, { audioStreamIndex: 2 }).method).toBe(PlaybackMethod.directPlay);
        });

        it("does not play the wrong track if the default is not the first one", () => {
            const japaneseFirst = mp4({ audioStreams: [audio({ index: 1, isDefault: false }), audio({ index: 2 })] });

            expect(decidePlayback(japaneseFirst, browser)).toMatchObject({ method: PlaybackMethod.remux, audio: { index: 2 } });
        });
    });

    it.each([
        ["another codec", video({ codec: "hevc", profile: "Main 10", bitDepth: 10 }), PlaybackProblem.videoCodec],
        ["10 bit", video({ profile: "High 10", bitDepth: 10 }), PlaybackProblem.videoProfile],
        ["another profile", video({ profile: "High 4:4:4 Predictive" }), PlaybackProblem.videoProfile],
        ["a high resolution", video({ width: 7680, height: 4320 }), PlaybackProblem.resolution],
        ["Dolby Vision without a compatible picture", video({ dolbyVisionProfile: 5 }), PlaybackProblem.dolbyVision],
    ])("explains why it cannot play %s", (_, stream, problem) => {
        for (const file of [mp4({ videoStreams: [stream] }), mkv({ videoStreams: [stream] })]) {
            expect(decidePlayback(file, { ...browser, hls: undefined })).toEqual({ method: null, problem });
        }
    });

    describe("with video that the device does not play", () => {
        const hevc = video({ codec: "hevc", profile: "Main 10", bitDepth: 10, width: 3840, height: 2160 });

        it.each([hevc, video({ profile: "High 10", bitDepth: 10 }), video({ width: 7680, height: 4320 })])("converts it", (stream) => {
            for (const file of [mp4({ videoStreams: [stream] }), mkv({ videoStreams: [stream] })]) {
                expect(decidePlayback(file, browser)).toMatchObject({
                    method: PlaybackMethod.convertVideo,
                    videoConversion: { maxHeight: 1080 },
                    audioMode: "copy",
                });
            }
        });

        it("converts the audio only if necessary", () => {
            const file = mkv({ videoStreams: [hevc], audioStreams: [audio({ codec: "dts", channels: 6 })] });
            const unknownAudio = mkv({ videoStreams: [hevc], audioStreams: [audio({ codec: "unknown" })] });

            expect(decidePlayback(file, browser)).toMatchObject({ method: PlaybackMethod.convertVideo, audioMode: "stereo" });
            expect(decidePlayback(mkv({ videoStreams: [hevc], audioStreams: [] }), browser).method).toBe(PlaybackMethod.convertVideo);
            expect(decidePlayback(unknownAudio, browser)).toEqual({ method: null, problem: PlaybackProblem.audioCodec });
        });

        it("respects the highest resolution of the device", () => {
            const withLimit = (maxWidth: number, maxHeight: number) => ({
                ...browser,
                files: [],
                hls: { video: [{ ...h264, maxWidth, maxHeight }], audio: [aac] },
            });
            const file = mkv({ videoStreams: [hevc] });

            expect(decidePlayback(file, withLimit(1280, 720))).toMatchObject({ videoConversion: { maxHeight: 720 } });
            expect(decidePlayback(file, withLimit(854, 480))).toMatchObject({ videoConversion: { maxHeight: 480 } });
            expect(decidePlayback(file, withLimit(320, 240)).method).toBeNull();
        });

        it("does not convert HDR and unknown codecs", () => {
            const hdr = mkv({ videoStreams: [{ ...hevc, dynamicRange: "hdr10" }] });
            const dolbyVision = mkv({ videoStreams: [{ ...hevc, dynamicRange: "dolbyVision", dolbyVisionProfile: 5 }] });

            expect(decidePlayback(hdr, browser)).toEqual({ method: null, problem: PlaybackProblem.videoCodec });
            expect(decidePlayback(dolbyVision, browser).method).toBeNull();
            expect(decidePlayback(mkv({ videoStreams: [video({ codec: "unknown" })] }), browser).method).toBeNull();
        });
    });

    describe("with a quality that the viewer chooses", () => {
        const hevc = { codec: "hevc", profile: "Main" };

        it.each([
            ["a 1080p video", video(), [720, 480]],
            ["a 4K video", video({ width: 3840, height: 2160 }), [1080, 720, 480]],
            ["a cropped movie", video({ width: 1920, height: 800 }), [720, 480]],
            ["a portrait video", video({ width: 720, height: 1280 }), [480]],
            ["a video that is hardly larger", video({ width: 1920, height: 1088 }), [720, 480]],
            ["a small video", video({ width: 720, height: 480 }), []],
            ["a video that is converted to 1080p anyway", video({ ...hevc, width: 3840, height: 2160 }), [720, 480]],
            ["HDR", video({ width: 3840, height: 2160, dynamicRange: "hdr10" }), []],
        ])("offers only lower qualities for %s", (_, stream, heights) => {
            expect(getSelectableHeights({ video: stream }, browser)).toEqual(heights);
        });

        it("offers nothing without HLS", () => {
            expect(getSelectableHeights({ video: video() }, { ...browser, hls: undefined })).toEqual([]);
        });

        it("converts a video that the device could play", () => {
            expect(decidePlayback(mp4(), browser, { maxHeight: 720 })).toMatchObject({
                method: PlaybackMethod.convertVideo,
                videoConversion: { maxHeight: 720 },
                audioMode: "copy",
            });
        });

        it("ignores a quality that is not lower than the original", () => {
            expect(decidePlayback(mp4(), browser, { maxHeight: 1080 }).method).toBe(PlaybackMethod.directPlay);
            expect(decidePlayback(mkv({ videoStreams: [video(hevc)] }), browser, { maxHeight: 1080 })).toMatchObject({
                videoConversion: { maxHeight: 1080 },
            });
        });
    });

    describe("with limits of the admins", () => {
        const limits = { isVideoAllowed: true, isAudioAllowed: true, maxHeight: 1080 };
        const hevc = mkv({ videoStreams: [video({ codec: "hevc", profile: "Main" })] });
        const problem = PlaybackProblem.transcodingNotAllowed;

        it("does not convert video", () => {
            const choices = { limits: { ...limits, isVideoAllowed: false } };

            expect(decidePlayback(hevc, browser, choices)).toEqual({ method: null, problem });
            expect(getSelectableHeights({ video: video() }, browser, choices.limits)).toEqual([]);
            expect(decidePlayback(mp4(), browser, { ...choices, maxHeight: 720 }).method).toBe(PlaybackMethod.directPlay);
        });

        it("does not convert audio", () => {
            const choices = { limits: { ...limits, isAudioAllowed: false } };
            const unsupportedAudio = mkv({ audioStreams: [audio({ codec: "dts" })] });

            expect(decidePlayback(unsupportedAudio, browser, choices)).toEqual({ method: null, problem });
            expect(decidePlayback(mkv(), browser, choices).method).toBe(PlaybackMethod.remux);
        });

        it("offers no lower quality if it would need converted audio that is not allowed", () => {
            const choices = { limits: { ...limits, isAudioAllowed: false }, maxHeight: 480 };
            const mp3 = { codec: "mp3", maxChannels: 2 };
            const device = { ...browser, files: [{ container: "mp4", video: [h264], audio: [mp3] }] };
            const file = mp4({ audioStreams: [audio({ codec: "mp3" })] });

            expect(getSelectableHeights({ video: video(), audio: file.audioStreams[0] }, device, choices.limits)).toEqual([]);
            expect(decidePlayback(file, device, choices).method).toBe(PlaybackMethod.directPlay);
        });

        it("limits the resolution of converted videos, but not of others", () => {
            const choices = { limits: { ...limits, maxHeight: 720 } };

            expect(decidePlayback(hevc, browser, choices)).toMatchObject({ videoConversion: { maxHeight: 720 } });
            expect(getSelectableHeights({ video: video({ width: 3840, height: 2160 }) }, browser, choices.limits)).toEqual([720, 480]);
            expect(decidePlayback(mp4(), browser, choices).method).toBe(PlaybackMethod.directPlay);
        });

        it("keeps the reason if the video could not be converted anyway", () => {
            const hdr = mkv({ videoStreams: [video({ codec: "hevc", dynamicRange: "hdr10" })] });

            expect(decidePlayback(hdr, browser, { limits: { ...limits, isVideoAllowed: false } })).toEqual({
                method: null,
                problem: PlaybackProblem.videoCodec,
            });
        });
    });

    it("prefers a version that needs no converted video, and then the best picture with the least work", () => {
        const size = (width: number, height: number) => ({ width, height });
        const decide = (stream: Partial<VideoStream>, create = mkv) => decidePlayback(create({ videoStreams: [video(stream)] }), browser);
        const sorted = [
            decide({}, mp4),
            decide({}),
            decide(size(1280, 720), mp4),
            decide({ codec: "hevc" }),
            decide({ codec: "hevc", ...size(3840, 2160) }),
            decide({ codec: "hevc", ...size(1280, 720) }),
            decide({ codec: "hevc", dynamicRange: "hdr10" }),
        ];

        expect(sorted.toReversed().sort(compareDecisions)).toEqual(sorted);
    });

    it("prefers a version in the chosen quality to a larger one that cannot be converted", () => {
        const hdr = mp4({ videoStreams: [video({ width: 3840, height: 2160, dynamicRange: "hdr10" })] });
        const small = mp4({ videoStreams: [video({ width: 720, height: 480 })] });
        const sort = (files: PlayableFile[], maxHeight?: number) =>
            files.map((file) => decidePlayback(file, browser, { maxHeight })).sort((a, b) => compareDecisions(a, b, maxHeight));

        expect(sort([hdr, mp4()], 480)[0]).toMatchObject({ method: PlaybackMethod.convertVideo, video: { height: 1080 } });
        expect(sort([hdr, mp4(), small], 480)[0]).toMatchObject({ method: PlaybackMethod.directPlay, video: { height: 480 } });
        expect(sort([mp4(), hdr])[0]).toMatchObject({ method: PlaybackMethod.directPlay, video: { height: 2160 } });
    });

    it("plays portrait videos and other versions of Dolby Vision", () => {
        expect(decidePlayback(mp4({ videoStreams: [video({ width: 2160, height: 3840 })] }), browser).method).toBe(PlaybackMethod.directPlay);
        expect(decidePlayback(mp4({ videoStreams: [video({ dolbyVisionProfile: 8 })] }), browser).method).toBe(PlaybackMethod.directPlay);
    });

    it("explains other problems", () => {
        const onlyFiles = { ...browser, hls: undefined };
        expect(decidePlayback(mkv(), onlyFiles)).toEqual({ method: null, problem: PlaybackProblem.container });
        expect(decidePlayback(mp4({ videoStreams: [] }), browser)).toEqual({ method: null, problem: PlaybackProblem.noFile });
        expect(decidePlayback(mkv({ audioStreams: [audio({ codec: "unknown" })] }), browser)).toEqual({
            method: null,
            problem: PlaybackProblem.audioCodec,
        });
    });
});
