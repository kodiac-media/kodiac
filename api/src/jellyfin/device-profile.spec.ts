import { decidePlayback } from "@src/playback/decide-playback";
import { describe, expect, it } from "vitest";

import { type DeviceProfile, toPlaybackDevice } from "./device-profile";

type File = Parameters<typeof toPlaybackDevice>[1];

const h264: File["videoStreams"][number] = {
    index: 0,
    codec: "h264",
    profile: "High",
    width: 1920,
    height: 1080,
    bitDepth: 8,
    dynamicRange: "sdr",
    level: 41,
};
const hevc: File["videoStreams"][number] = { ...h264, codec: "hevc", profile: "Main 10", bitDepth: 10, dynamicRange: "hdr10" };
const aac: File["audioStreams"][number] = { index: 1, codec: "aac", channels: 2, isDefault: true };
const dts: File["audioStreams"][number] = { index: 2, codec: "dts", channels: 6, isDefault: false };
const mp4: File = { path: "a.mp4", container: "mov,mp4,m4a", videoStreams: [h264], audioStreams: [aac] };
const mkv: File = { ...mp4, path: "a.mkv", container: "matroska,webm" };

const profile: DeviceProfile = {
    DirectPlayProfiles: [{ Type: "Video", Container: "mp4,m4v", VideoCodec: "h264,hevc", AudioCodec: "aac,ac3" }],
    TranscodingProfiles: [
        { Type: "Video", Protocol: "hls", Container: "mp4", VideoCodec: "hevc,h264", AudioCodec: "aac,ac3", MaxAudioChannels: "6" },
    ],
    CodecProfiles: [
        {
            Type: "Video",
            Codec: "h264",
            Conditions: [
                { Condition: "EqualsAny", Property: "VideoProfile", Value: "high|main", IsRequired: false },
                { Condition: "LessThanEqual", Property: "VideoLevel", Value: "52", IsRequired: false },
                { Condition: "NotEquals", Property: "IsAnamorphic", Value: "true", IsRequired: false },
            ],
        },
        {
            Type: "Video",
            Codec: "hevc",
            Conditions: [{ Condition: "EqualsAny", Property: "VideoCodecTag", Value: "hvc1|dvh1", IsRequired: true }],
        },
    ],
};

function decide(file: File, { deviceProfile = profile, audioStreamIndex = 1, allowDirectPlay = true } = {}) {
    const device = toPlaybackDevice(deviceProfile, file, { audioStreamIndex, allowDirectPlay, allowHls: true });
    const decision = decidePlayback(file, device, audioStreamIndex);
    return [decision.method, "audioMode" in decision ? decision.audioMode : undefined];
}

describe("toPlaybackDevice", () => {
    it("plays a file that fits", () => {
        expect(decide(mp4)).toEqual(["directPlay", undefined]);
    });

    it("changes only the container if the app does not know it", () => {
        expect(decide(mkv)).toEqual(["remux", "copy"]);
        expect(decide(mp4, { allowDirectPlay: false })).toEqual(["remux", "copy"]);
    });

    it("converts audio that the app does not know", () => {
        expect(decide({ ...mkv, audioStreams: [aac, dts] }, { audioStreamIndex: 2 })).toEqual(["convertAudio", "surround"]);
    });

    it("respects the conditions of a codec", () => {
        expect(decide({ ...mp4, videoStreams: [{ ...h264, profile: "High 10", bitDepth: 10 }] })[0]).toBeNull();
        expect(decide({ ...mp4, videoStreams: [{ ...h264, level: 62 }] })[0]).toBeNull();
    });

    it("does not play a file if a required value is not known, but HLS, where it is", () => {
        expect(decide({ ...mp4, videoStreams: [hevc] })).toEqual(["remux", "copy"]);
    });

    it("plays other audio tracks of a file only if the app allows it", () => {
        const file = { ...mp4, audioStreams: [aac, { ...aac, index: 2, isDefault: false }] };
        const deviceProfile: DeviceProfile = {
            ...profile,
            CodecProfiles: [
                { Type: "VideoAudio", Conditions: [{ Condition: "Equals", Property: "IsSecondaryAudio", Value: "false", IsRequired: false }] },
            ],
        };
        expect(decide(file, { audioStreamIndex: 2 })[0]).toBe("directPlay");
        expect(decide(file, { audioStreamIndex: 1, deviceProfile })[0]).toBe("directPlay");
        expect(decide(file, { audioStreamIndex: 2, deviceProfile })[0]).not.toBe("directPlay");
    });

    it("plays nothing without a profile that fits", () => {
        expect(decide(mp4, { deviceProfile: {} })[0]).toBeNull();
        expect(decide({ ...mp4, videoStreams: [{ ...h264, codec: "vc1" }] })[0]).toBeNull();
    });
});
