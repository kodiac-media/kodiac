import type { components } from "@src/media/media-service.generated";
import { extname } from "path";

type Schemas = components["schemas"];
type VideoStream = Schemas["VideoStream"];
type AudioStream = Schemas["AudioStream"];
type AudioMode = Schemas["AudioMode"];
type VideoConversion = Pick<Schemas["VideoConversion"], "maxHeight">;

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
    convertVideo = "convertVideo",
}

export enum PlaybackProblem {
    noFile = "noFile",
    videoCodec = "videoCodec",
    videoProfile = "videoProfile",
    resolution = "resolution",
    dolbyVision = "dolbyVision",
    container = "container",
    audioCodec = "audioCodec",
    transcodingNotAllowed = "transcodingNotAllowed",
}

export type PlaybackDecision =
    | { method: PlaybackMethod.directPlay; video: VideoStream; audio?: AudioStream }
    | { method: PlaybackMethod.remux | PlaybackMethod.convertAudio; video: VideoStream; audio?: AudioStream; audioMode?: AudioMode }
    | { method: PlaybackMethod.convertVideo; video: VideoStream; videoConversion: VideoConversion; audio?: AudioStream; audioMode?: AudioMode }
    | { method: null; problem: PlaybackProblem };

/** Codecs that fMP4 segments can contain */
const HLS_VIDEO_CODECS = ["h264", "hevc", "av1", "vp9"];
const HLS_AUDIO_CODECS = ["aac", "ac3", "eac3", "flac", "mp3", "opus"];
const CONVERTED_AUDIO_CODEC = "aac";
const SURROUND_CHANNELS = 6;
const CONVERTED_VIDEO = { codec: "h264", profile: "High", bitDepth: 8 };
/** Heights to which Kodiac converts videos, from the best to the worst quality */
export const CONVERTED_HEIGHTS = [1080, 720, 480];
/** A slightly smaller picture would only cost quality and computing power. */
const MIN_REDUCTION = 1.05;

/** What the admins allow */
export interface TranscodingLimits {
    isVideoAllowed: boolean;
    isAudioAllowed: boolean;
    maxHeight: number;
}

const NO_LIMITS: TranscodingLimits = { isVideoAllowed: true, isAudioAllowed: true, maxHeight: Infinity };

interface PlaybackChoices {
    audioStreamIndex?: number;
    /** Lower quality that the viewer has chosen. Ignored if the original is not larger. */
    maxHeight?: number;
    limits?: TranscodingLimits;
}

/** This profile has no picture that devices without Dolby Vision can show in the right colors. */
const DOLBY_VISION_ONLY_PROFILE = 5;

/** Takes the first way that works: unchanged file, other container, converted audio, converted video. */
export function decidePlayback(file: PlayableFile, device: PlaybackDevice, choices: PlaybackChoices = {}): PlaybackDecision {
    const decision = findPlaybackMethod(file, device, choices);
    if (decision.method === null && choices.limits && findPlaybackMethod(file, device, { ...choices, limits: NO_LIMITS }).method !== null) {
        return { method: null, problem: PlaybackProblem.transcodingNotAllowed };
    }
    return decision;
}

function findPlaybackMethod(
    file: PlayableFile,
    device: PlaybackDevice,
    { audioStreamIndex, maxHeight, limits = NO_LIMITS }: PlaybackChoices,
): PlaybackDecision {
    const video = file.videoStreams.at(0);
    if (!video) {
        return { method: null, problem: PlaybackProblem.noFile };
    }
    const audio = pickAudioStream(file.audioStreams, audioStreamIndex);

    const isReduced = maxHeight !== undefined && getSelectableHeights({ video, audio }, device, limits).includes(maxHeight);
    const container = getContainer(file);
    // Devices play the first audio track if they cannot select another one
    const canPlayTrack = device.canSelectAudioTrack || audio === file.audioStreams.at(0);
    const formats = device.files.filter((format) => format.container === container);
    if (!isReduced && canPlayTrack && formats.some((format) => canPlayVideo(format, video) && canPlayAudio(format, audio))) {
        return { method: PlaybackMethod.directPlay, video, audio };
    }

    const { hls } = device;
    const canCopyVideo = !isReduced && hls && HLS_VIDEO_CODECS.includes(video.codec) && canPlayVideo(hls, video);
    const videoConversion = hls && !canCopyVideo ? getVideoConversion(hls, video, limits, isReduced ? maxHeight : undefined) : undefined;
    if (!hls || (!canCopyVideo && !videoConversion)) {
        return { method: null, problem: getVideoProblem([...device.files, ...(hls ? [hls] : [])], video) };
    }

    const audioMode = audio && getAudioMode(hls, audio, device.outputChannels, limits);
    if (audioMode === null) {
        return { method: null, problem: PlaybackProblem.audioCodec };
    }
    if (videoConversion) {
        return { method: PlaybackMethod.convertVideo, video, videoConversion, audio, audioMode };
    }
    const isAudioCopied = !audioMode || audioMode === "copy";
    return { method: isAudioCopied ? PlaybackMethod.remux : PlaybackMethod.convertAudio, video, audio, audioMode };
}

/** Returns `undefined` if the video cannot be converted for the device. */
function getVideoConversion(
    { video: codecs }: DeviceFormat,
    { codec, dynamicRange }: VideoStream,
    limits: TranscodingLimits,
    highest = Infinity,
): VideoConversion | undefined {
    if (!limits.isVideoAllowed) {
        return undefined;
    }
    // HDR would have wrong colors, because its brightness is not converted
    if (codec === "unknown" || dynamicRange !== "sdr") {
        return undefined;
    }
    const maxHeight = CONVERTED_HEIGHTS.find(
        (height) =>
            height <= Math.min(highest, limits.maxHeight) &&
            codecs.some(
                (device) =>
                    device.codec === CONVERTED_VIDEO.codec &&
                    device.profiles.includes(CONVERTED_VIDEO.profile) &&
                    device.maxBitDepth >= CONVERTED_VIDEO.bitDepth &&
                    device.maxHeight >= height &&
                    device.maxWidth >= (height * 16) / 9 - 1,
            ),
    );
    return maxHeight === undefined ? undefined : { maxHeight };
}

/** Lower qualities that the viewer can choose. Empty if the video or its audio cannot be converted for the device. */
export function getSelectableHeights(
    { video, audio }: { video: VideoStream; audio?: AudioStream },
    { files, hls, outputChannels }: PlaybackDevice,
    limits = NO_LIMITS,
): number[] {
    const conversion = hls && getVideoConversion(hls, video, limits);
    // The original can play even if its audio does not fit into a converted video
    if (!conversion || (audio && getAudioMode(hls, audio, outputChannels, limits) === null)) {
        return [];
    }
    const canPlayOriginal = [...files, hls].some((format) => canPlayVideo(format, video));
    // Without a choice, a video that the device cannot play already has the highest of these qualities
    return CONVERTED_HEIGHTS.filter(
        (height) => isLarger(video, height) && (canPlayOriginal ? height <= conversion.maxHeight : height < conversion.maxHeight),
    );
}

function isLarger({ width, height }: VideoStream, maxHeight: number): boolean {
    const [shortSide, longSide] = [width, height].sort((a, b) => a - b);
    return shortSide > maxHeight * MIN_REDUCTION || longSide > ((maxHeight * 16) / 9) * MIN_REDUCTION;
}

/** Returns `null` if the audio cannot be converted for the device. */
function getAudioMode(hls: DeviceFormat, audio: AudioStream, outputChannels: number, limits: TranscodingLimits): AudioMode | null {
    if (HLS_AUDIO_CODECS.includes(audio.codec) && canPlayAudio(hls, audio)) {
        return "copy";
    }
    const converted = hls.audio.find(({ codec }) => codec === CONVERTED_AUDIO_CODEC);
    if (!limits.isAudioAllowed || !converted || audio.codec === "unknown" || audio.channels === 0) {
        return null;
    }
    return Math.min(audio.channels, converted.maxChannels, outputChannels) >= SURROUND_CHANNELS ? "surround" : "stereo";
}

/**
 * Sorts the best version first. Prefers the highest resolution that the device plays, and then the way with the least work.
 * Converting video needs so much computing power that every other version comes first. If the viewer has chosen a lower
 * quality with `maxHeight`, versions that are larger come last.
 */
export function compareDecisions(a: PlaybackDecision, b: PlaybackDecision, maxHeight = Infinity): number {
    const [priorityA, priorityB] = [getPriority(a, maxHeight), getPriority(b, maxHeight)];
    const difference = priorityA.findIndex((value, index) => value !== priorityB[index]);
    return difference === -1 ? 0 : priorityB[difference] - priorityA[difference];
}

function getPriority(decision: PlaybackDecision, maxHeight: number): number[] {
    if (decision.method === null) {
        return [0, 0, 0, 0];
    }
    const { width, height } = decision.video;
    if (decision.method === PlaybackMethod.convertVideo) {
        const visibleHeight = Math.min(width, height, decision.videoConversion.maxHeight);
        // With the same result, a smaller original is less work
        return [2, 1, visibleHeight, -width * height];
    }
    const methods = [PlaybackMethod.convertAudio, PlaybackMethod.remux, PlaybackMethod.directPlay];
    return [isLarger(decision.video, maxHeight) ? 1 : 2, 2, width * height, methods.indexOf(decision.method)];
}

/** Falls back to the default track of the file. */
function pickAudioStream(streams: AudioStream[], index?: number | null): AudioStream | undefined {
    return streams.find((stream) => stream.index === index) ?? streams.find((stream) => stream.isDefault) ?? streams.at(0);
}

function getContainer({ container, path }: PlayableFile): string {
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
