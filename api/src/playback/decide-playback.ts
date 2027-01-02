import type { components } from "@src/media/media-service.generated";
import { extname } from "path";

type Schemas = components["schemas"];
type VideoStream = Schemas["VideoStream"];
type AudioStream = Schemas["AudioStream"];
type AudioMode = Schemas["AudioMode"];

interface DeviceVideoCodec {
    codec: string;
    profiles: string[];
    maxBitDepth: number;
    maxWidth: number;
    maxHeight: number;
    dolbyVisionProfiles: number[];
}

interface DeviceFormat {
    video: DeviceVideoCodec[];
    audio: { codec: string; maxChannels: number }[];
}

export interface PlaybackDevice {
    files: (DeviceFormat & { container: string })[];
    hls?: DeviceFormat;
    outputChannels: number;
    canSelectAudioTrack: boolean;
}

export interface PlayableFile {
    path: string;
    container?: string | null;
    videoStreams: VideoStream[];
    audioStreams: AudioStream[];
}

export enum PlaybackMethod {
    directPlay = "directPlay",
    remux = "remux",
    convertAudio = "convertAudio",
}

export enum PlaybackProblem {
    noFile = "noFile",
    videoCodec = "videoCodec",
    videoProfile = "videoProfile",
    resolution = "resolution",
    dolbyVision = "dolbyVision",
    container = "container",
    audioCodec = "audioCodec",
}

export type PlaybackDecision =
    | { method: PlaybackMethod.directPlay; video: VideoStream; audio?: AudioStream }
    | { method: PlaybackMethod.remux | PlaybackMethod.convertAudio; video: VideoStream; audio?: AudioStream; audioMode?: AudioMode }
    | { method: null; problem: PlaybackProblem };

/** Codecs that fMP4 segments can contain */
const HLS_VIDEO_CODECS = ["h264", "hevc", "av1", "vp9"];
const HLS_AUDIO_CODECS = ["aac", "ac3", "eac3", "flac", "mp3", "opus"];
const CONVERTED_AUDIO_CODEC = "aac";
const SURROUND_CHANNELS = 6;
/** This profile has no picture that devices without Dolby Vision can show in the right colors. */
const DOLBY_VISION_ONLY_PROFILE = 5;

/** Takes the first way that works: unchanged file, other container, converted audio. The video itself is never converted. */
export function decidePlayback(file: PlayableFile, device: PlaybackDevice, audioStreamIndex?: number | null): PlaybackDecision {
    const video = file.videoStreams.at(0);
    if (!video) {
        return { method: null, problem: PlaybackProblem.noFile };
    }
    const audio = pickAudioStream(file.audioStreams, audioStreamIndex);

    const container = getContainer(file);
    // Devices play the first audio track if they cannot select another one
    const canPlayTrack = device.canSelectAudioTrack || audio === file.audioStreams.at(0);
    const formats = device.files.filter((format) => format.container === container);
    if (canPlayTrack && formats.some((format) => canPlayVideo(format, video) && canPlayAudio(format, audio))) {
        return { method: PlaybackMethod.directPlay, video, audio };
    }

    const { hls } = device;
    if (!hls || !HLS_VIDEO_CODECS.includes(video.codec) || !canPlayVideo(hls, video)) {
        return { method: null, problem: getVideoProblem([...device.files, ...(hls ? [hls] : [])], video) };
    }
    if (!audio || (HLS_AUDIO_CODECS.includes(audio.codec) && canPlayAudio(hls, audio))) {
        return { method: PlaybackMethod.remux, video, audio, audioMode: audio && "copy" };
    }

    const converted = hls.audio.find(({ codec }) => codec === CONVERTED_AUDIO_CODEC);
    if (!converted || audio.codec === "unknown" || audio.channels === 0) {
        return { method: null, problem: PlaybackProblem.audioCodec };
    }
    const hasSurround = Math.min(audio.channels, converted.maxChannels, device.outputChannels) >= SURROUND_CHANNELS;
    return { method: PlaybackMethod.convertAudio, video, audio, audioMode: hasSurround ? "surround" : "stereo" };
}

/** Falls back to the default track of the file. */
function pickAudioStream(streams: AudioStream[], index?: number | null): AudioStream | undefined {
    return streams.find((stream) => stream.index === index) ?? streams.find((stream) => stream.isDefault) ?? streams.at(0);
}

export function getContainer({ container, path }: Pick<PlayableFile, "container" | "path">): string {
    const names = container?.split(",") ?? [];
    if (names.includes("mp4")) {
        return "mp4";
    }
    if (names.includes("matroska")) {
        return extname(path).toLowerCase() === ".webm" ? "webm" : "matroska";
    }
    return names[0] ?? "";
}

function canPlayVideo(format: DeviceFormat, video: VideoStream): boolean {
    return format.video.some((codec) => findVideoProblem(codec, video) === null);
}

function canPlayAudio(format: DeviceFormat, audio: AudioStream | undefined): boolean {
    return !audio || format.audio.some(({ codec, maxChannels }) => codec === audio.codec && audio.channels <= maxChannels);
}

function findVideoProblem(device: DeviceVideoCodec, video: VideoStream): PlaybackProblem | null {
    if (device.codec !== video.codec) {
        return PlaybackProblem.videoCodec;
    }
    if (video.dolbyVisionProfile === DOLBY_VISION_ONLY_PROFILE && !device.dolbyVisionProfiles.includes(DOLBY_VISION_ONLY_PROFILE)) {
        return PlaybackProblem.dolbyVision;
    }
    if (video.bitDepth > device.maxBitDepth || (video.profile && !device.profiles.includes(video.profile))) {
        return PlaybackProblem.videoProfile;
    }
    // Portrait videos need the same performance as landscape videos
    const [height, width] = [video.width, video.height].sort((a, b) => a - b);
    return width > device.maxWidth || height > device.maxHeight ? PlaybackProblem.resolution : null;
}

/** Explains the format that comes closest to the video. */
function getVideoProblem(formats: DeviceFormat[], video: VideoStream): PlaybackProblem {
    const problems = formats.flatMap((format) => format.video.map((codec) => findVideoProblem(codec, video)));
    const byRelevance = [PlaybackProblem.resolution, PlaybackProblem.videoProfile, PlaybackProblem.dolbyVision];
    if (problems.includes(null)) {
        return PlaybackProblem.container;
    }
    return byRelevance.find((problem) => problems.includes(problem)) ?? PlaybackProblem.videoCodec;
}
