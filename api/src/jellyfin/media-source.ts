import type { MediaFile } from "@src/library/entities/media-file.entity";
import { getDefaultAudioIndex, getDefaultSubtitleIndex, isTrackHidden } from "@src/library/media-file-tracks";
import { getPlayableSubtitles } from "@src/playback/subtitles";

import type { DeviceProfile } from "./device-profile";
import { toJellyfinId } from "./ids";
import { toTicks } from "./jellyfin-item.mapper";
import { getContainerNames, getVideoRangeType } from "./media-format";

export type MediaSource = Record<string, unknown>;

interface SubtitleOptions {
    /** Without it, all texts are delivered as separate files. */
    profiles?: NonNullable<DeviceProfile["SubtitleProfiles"]>;
    isFilePlayed: boolean;
    getUrl: (index: number) => string;
}

const MAX_SD_HEIGHT = 576;
const MIN_4K_WIDTH = 3200;

/** Describes a file without its path. The name is the one that the viewer chooses between. */
export function getMediaSource(file: MediaFile, subtitles: SubtitleOptions): MediaSource {
    const id = toJellyfinId(file.id);
    const [video] = file.videoStreams;
    return {
        Id: id,
        ETag: id,
        Name: [file.edition, video && getResolution(video)].filter(Boolean).join(" · "),
        Protocol: "File",
        Type: "Default",
        Container: getContainerNames(file).at(0),
        Size: file.size,
        Bitrate: file.bitRate ?? undefined,
        RunTimeTicks: file.durationMs ? toTicks(file.durationMs) : undefined,
        IsRemote: false,
        IsInfiniteStream: false,
        ReadAtNativeFramerate: false,
        IgnoreDts: false,
        IgnoreIndex: false,
        GenPtsInput: false,
        RequiresOpening: false,
        RequiresClosing: false,
        RequiresLooping: false,
        SupportsProbing: false,
        SupportsDirectPlay: true,
        SupportsDirectStream: true,
        SupportsTranscoding: true,
        HasSegments: false,
        VideoType: "VideoFile",
        Formats: [],
        RequiredHttpHeaders: {},
        MediaAttachments: [],
        MediaStreams: [...file.videoStreams.map(getVideoStream), ...getAudioStreams(file), ...getSubtitleStreams(file, subtitles)],
        DefaultAudioStreamIndex: getDefaultAudioIndex(file),
        DefaultSubtitleStreamIndex: getDefaultSubtitleIndex(file) ?? -1,
    };
}

function getResolution({ width, height }: { width: number; height: number }): string {
    return width >= MIN_4K_WIDTH ? "4K" : height <= MAX_SD_HEIGHT && width <= 1024 ? "SD" : width > 1280 || height > 720 ? "1080p" : "720p";
}

const baseStream = { IsForced: false, IsHearingImpaired: false, IsExternal: false, IsInterlaced: false, IsTextSubtitleStream: false };

function getVideoStream(stream: MediaFile["videoStreams"][number], position: number) {
    const { index, codec, profile, level, width, height, bitDepth, frameRate, dynamicRange } = stream;
    return {
        ...baseStream,
        Type: "Video",
        Index: index,
        Codec: codec,
        Profile: profile ?? undefined,
        Level: level ?? undefined,
        Width: width,
        Height: height,
        BitDepth: bitDepth,
        AverageFrameRate: frameRate ?? undefined,
        RealFrameRate: frameRate ?? undefined,
        VideoRange: dynamicRange === "sdr" ? "SDR" : "HDR",
        VideoRangeType: getVideoRangeType(stream),
        DisplayTitle: `${getResolution(stream)} ${codec.toUpperCase()}`,
        IsDefault: position === 0,
        SupportsExternalStream: false,
    };
}

function getAudioStreams(file: MediaFile) {
    const defaultIndex = getDefaultAudioIndex(file);
    return file.audioStreams
        .filter(({ index }) => !isTrackHidden(file, index))
        .map(({ index, codec, channels, language, title, profile }) => ({
            ...baseStream,
            Type: "Audio",
            Index: index,
            Codec: codec,
            Profile: profile ?? undefined,
            Channels: channels,
            Language: language ?? undefined,
            Title: title ?? undefined,
            DisplayTitle: [title || language, codec.toUpperCase(), channels > 2 ? `${channels - 1}.1` : "Stereo"].filter(Boolean).join(" · "),
            IsDefault: index === defaultIndex,
            SupportsExternalStream: false,
        }));
}

function getSubtitleStreams(file: MediaFile, { profiles, isFilePlayed, getUrl }: SubtitleOptions) {
    const defaultIndex = getDefaultSubtitleIndex(file);
    const textIndexes = new Set(getPlayableSubtitles(file).map(({ index }) => index));
    const supports = (method: string, formats: string[]) =>
        !profiles || profiles.some(({ Format, Method }) => Method === method && formats.includes(String(Format).toLowerCase()));
    return file.subtitleStreams
        .filter(({ index }) => !isTrackHidden(file, index))
        .map(({ index, codec, language, title, isForced }) => {
            const isText = textIndexes.has(index);
            // The player reads it from the file itself, which keeps its style
            const isEmbedded = isFilePlayed && profiles !== undefined && supports("Embed", [codec, ...(subtitleAliases[codec] ?? [])]);
            const isExternal = !isEmbedded && isText && supports("External", ["vtt", "webvtt"]);
            return {
                ...baseStream,
                Type: "Subtitle",
                Index: index,
                Codec: codec,
                Language: language ?? undefined,
                Title: title ?? undefined,
                DisplayTitle: title || language || codec.toUpperCase(),
                IsDefault: index === defaultIndex,
                IsForced: isForced,
                IsTextSubtitleStream: isText,
                SupportsExternalStream: isText,
                DeliveryMethod: isEmbedded ? "Embed" : isExternal ? "External" : "Drop",
                ...(isExternal ? { DeliveryUrl: getUrl(index), IsExternalUrl: false } : {}),
            };
        });
}

const subtitleAliases: Record<string, string[]> = {
    subrip: ["srt"],
    webvtt: ["vtt"],
    hdmv_pgs_subtitle: ["pgssub", "pgs"],
    dvd_subtitle: ["dvdsub"],
    dvb_subtitle: ["dvbsub"],
};
