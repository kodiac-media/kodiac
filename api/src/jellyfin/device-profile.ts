import type { MediaFile } from "@src/library/entities/media-file.entity";
import { getContainer, type PlaybackDevice } from "@src/playback/decide-playback";

import { getContainerNames, getVideoRangeType } from "./media-format";

type File = Pick<MediaFile, "path" | "container" | "bitRate" | "videoStreams" | "audioStreams">;
type VideoStream = File["videoStreams"][number];
type AudioStream = File["audioStreams"][number];

interface ProfileCondition {
    Condition?: string;
    Property?: string;
    Value?: string | null;
    IsRequired?: boolean;
}

interface FormatProfile {
    Type?: string;
    Container?: string | null;
    VideoCodec?: string | null;
    AudioCodec?: string | null;
}

export interface DeviceProfile {
    DirectPlayProfiles?: FormatProfile[] | null;
    TranscodingProfiles?: (FormatProfile & { Protocol?: string; MaxAudioChannels?: string | null; Conditions?: ProfileCondition[] | null })[] | null;
    ContainerProfiles?: { Type?: string; Container?: string | null; Conditions?: ProfileCondition[] | null }[] | null;
    CodecProfiles?:
        | {
              Type?: string;
              Codec?: string | null;
              Container?: string | null;
              Conditions?: ProfileCondition[] | null;
              ApplyConditions?: ProfileCondition[] | null;
          }[]
        | null;
    SubtitleProfiles?: { Format?: string | null; Method?: string }[] | null;
}

interface StreamValues {
    file: File;
    video: VideoStream | undefined;
    audio: AudioStream | undefined;
    /** Kodiac writes it itself in HLS. For files, it is not known. */
    videoCodecTag?: string;
}

interface Options {
    audioStreamIndex?: number;
    allowDirectPlay: boolean;
    allowHls: boolean;
}

const MAX_CHANNELS = 8;
const STEREO_CHANNELS = 2;
// Kodiac only has HLS with fMP4. Players that accept HLS with MPEG-TS play it as well.
const HLS_CONTAINERS = ["mp4", "ts"];
const codecAliases: Record<string, string> = { h265: "hevc", avc: "h264", avc1: "h264", hvc1: "hevc", dca: "dts" };
const hlsCodecTags: Record<string, string> = { h264: "avc1", hevc: "hvc1" };

/**
 * Translates what a Jellyfin app can play. Its conditions depend on the file, so the result is only right for this one: it contains the
 * video of the file without limits if the app accepts it, and nothing otherwise.
 */
export function toPlaybackDevice(profile: DeviceProfile, file: File, { audioStreamIndex, allowDirectPlay, allowHls }: Options): PlaybackDevice {
    const video = file.videoStreams.at(0);
    const audio = file.audioStreams.find(({ index }) => index === audioStreamIndex);
    const values: StreamValues = { file, video, audio };
    const containers = getContainerNames(file);

    const canPlayFile =
        allowDirectPlay &&
        video !== undefined &&
        (profile.DirectPlayProfiles ?? []).some(
            (format) =>
                format.Type === "Video" &&
                containers.some((container) => accepts(format.Container, container)) &&
                accepts(format.VideoCodec, video.codec) &&
                (!audio || accepts(format.AudioCodec, audio.codec)),
        ) &&
        (profile.ContainerProfiles ?? [])
            .filter((format) => format.Type === "Video" && containers.some((container) => accepts(format.Container, container)))
            .every(({ Conditions }) => fulfillsAll(Conditions, values)) &&
        fulfillsCodecProfiles(profile, "Video", video.codec, containers, values) &&
        (!audio || fulfillsCodecProfiles(profile, "VideoAudio", audio.codec, containers, values));

    const hls = allowHls && video ? getHlsFormat(profile, video, values) : undefined;
    return {
        files: canPlayFile
            ? [
                  {
                      container: getContainer(file),
                      video: [toVideoCodec(video)],
                      audio: audio ? [{ codec: audio.codec, maxChannels: audio.channels }] : [],
                  },
              ]
            : [],
        hls: hls?.format,
        outputChannels: hls?.maxChannels ?? STEREO_CHANNELS,
        // Otherwise the profile contains a condition for other tracks than the first one
        canSelectAudioTrack: true,
    };
}

function getHlsFormat(
    profile: DeviceProfile,
    video: VideoStream,
    { file, audio }: StreamValues,
): { format: NonNullable<PlaybackDevice["hls"]>; maxChannels: number } | undefined {
    const values: StreamValues = { file, video, audio, videoCodecTag: hlsCodecTags[video.codec] };
    const target = (profile.TranscodingProfiles ?? []).find(
        (format) =>
            format.Type === "Video" &&
            String(format.Protocol).toLowerCase() === "hls" &&
            HLS_CONTAINERS.some((container) => accepts(format.Container, container)) &&
            accepts(format.VideoCodec, video.codec) &&
            fulfillsAll(format.Conditions, values),
    );
    if (!target || !fulfillsCodecProfiles(profile, "Video", video.codec, HLS_CONTAINERS, values)) {
        return undefined;
    }
    const maxChannels = Number(target.MaxAudioChannels) || MAX_CHANNELS;
    const canCopyAudio =
        audio && accepts(target.AudioCodec, audio.codec) && fulfillsCodecProfiles(profile, "VideoAudio", audio.codec, HLS_CONTAINERS, values);
    return {
        format: {
            video: [toVideoCodec(video)],
            audio: [
                ...(canCopyAudio ? [{ codec: audio.codec, maxChannels }] : []),
                // Every device plays it. Is only used if the audio cannot be copied.
                ...(audio?.codec === "aac" ? [] : [{ codec: "aac", maxChannels }]),
                ...(audio?.codec === "aac" && !canCopyAudio ? [{ codec: "aac", maxChannels: STEREO_CHANNELS }] : []),
            ],
        },
        maxChannels,
    };
}

function toVideoCodec({ codec, profile, bitDepth, width, height, dolbyVisionProfile }: VideoStream) {
    const longSide = Math.max(width, height);
    return {
        codec,
        profiles: profile ? [profile] : [],
        maxBitDepth: bitDepth,
        maxWidth: longSide,
        maxHeight: longSide,
        dolbyVisionProfiles: dolbyVisionProfile ? [dolbyVisionProfile] : [],
    };
}

/** An empty list accepts everything. With a minus at the start, it accepts everything else. */
function accepts(list: unknown, value: string): boolean {
    if (!list) {
        return true;
    }
    if (typeof list !== "string") {
        return false;
    }
    const isExcluding = list.startsWith("-");
    const names = (isExcluding ? list.slice(1) : list).split(",").map((name) => normalizeCodec(name.trim()));
    return names.includes(normalizeCodec(value)) !== isExcluding;
}

function normalizeCodec(name: string): string {
    const lowerCase = name.toLowerCase();
    return codecAliases[lowerCase] ?? lowerCase;
}

function fulfillsCodecProfiles(profile: DeviceProfile, type: string, codec: string, containers: string[], values: StreamValues): boolean {
    return (profile.CodecProfiles ?? [])
        .filter(
            ({ Type, Codec, Container, ApplyConditions }) =>
                Type === type &&
                accepts(Codec, codec) &&
                containers.some((container) => accepts(Container, container)) &&
                fulfillsAll(ApplyConditions, values),
        )
        .every(({ Conditions }) => fulfillsAll(Conditions, values));
}

function fulfillsAll(conditions: ProfileCondition[] | null | undefined, values: StreamValues): boolean {
    return (conditions ?? []).every((condition) => fulfills(condition, values));
}

function fulfills({ Condition, Property, Value, IsRequired }: ProfileCondition, values: StreamValues): boolean {
    const actual = getValue(Property, values);
    if (actual === undefined) {
        return !IsRequired;
    }
    const expected = String(Value ?? "");
    switch (Condition) {
        case "Equals":
        case "EqualsAny":
            return expected.split("|").some((option) => option.trim().toLowerCase() === String(actual).toLowerCase());
        case "NotEquals":
            return expected.toLowerCase() !== String(actual).toLowerCase();
        case "LessThanEqual":
            return Number(actual) <= Number(expected);
        case "GreaterThanEqual":
            return Number(actual) >= Number(expected);
        default:
            return false;
    }
}

/** `undefined` if Kodiac does not know the value */
function getValue(property: string | undefined, { file, video, audio, videoCodecTag }: StreamValues): string | number | boolean | undefined {
    switch (property) {
        case "Width":
            return video?.width;
        case "Height":
            return video?.height;
        case "VideoBitDepth":
            return video?.bitDepth;
        case "VideoProfile":
            return video?.profile ?? undefined;
        case "VideoLevel":
            return video?.level ?? undefined;
        case "VideoFramerate":
            return video?.frameRate ?? undefined;
        case "VideoRangeType":
            return video && getVideoRangeType(video);
        case "VideoBitrate":
            return file.bitRate ?? undefined;
        case "VideoCodecTag":
            return videoCodecTag;
        case "AudioChannels":
            return audio?.channels;
        case "IsSecondaryAudio":
            return audio && audio !== file.audioStreams.at(0);
        case "NumAudioStreams":
            return file.audioStreams.length;
        case "NumVideoStreams":
            return file.videoStreams.length;
        default:
            return undefined;
    }
}
