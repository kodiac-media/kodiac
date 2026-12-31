import type { GQLDeviceAudioCodecInput, GQLDeviceVideoCodecInput, GQLPlaybackDeviceInput } from "@src/graphql.generated";

type HlsSupport = "native" | "mediaSource" | null;

export interface Device {
    capabilities: GQLPlaybackDeviceInput;
    hlsSupport: HlsSupport;
}

interface VideoProbe {
    codec: string;
    profiles: string[];
    bitDepth: number;
    /** Identifiers for the levels that belong to `resolutions` */
    identifiers: [string, string, string];
}

/** Browsers only tell whether they support a level. Each level stands for its highest resolution with 60 frames per second. */
const resolutions = [
    { maxWidth: 2048, maxHeight: 1152 },
    { maxWidth: 4096, maxHeight: 2304 },
    { maxWidth: 8192, maxHeight: 4352 },
];

const videoProbes: VideoProbe[] = [
    {
        codec: "h264",
        profiles: ["Constrained Baseline", "Baseline"],
        bitDepth: 8,
        identifiers: ["avc1.42E02A", "avc1.42E033", "avc1.42E03D"],
    },
    { codec: "h264", profiles: ["Main"], bitDepth: 8, identifiers: ["avc1.4D402A", "avc1.4D4033", "avc1.4D403D"] },
    { codec: "h264", profiles: ["High"], bitDepth: 8, identifiers: ["avc1.64002A", "avc1.640033", "avc1.64003D"] },
    { codec: "h264", profiles: ["High 10"], bitDepth: 10, identifiers: ["avc1.6E002A", "avc1.6E0033", "avc1.6E003D"] },
    { codec: "hevc", profiles: ["Main"], bitDepth: 8, identifiers: ["hvc1.1.6.L123.B0", "hvc1.1.6.L153.B0", "hvc1.1.6.L183.B0"] },
    { codec: "hevc", profiles: ["Main 10"], bitDepth: 10, identifiers: ["hvc1.2.4.L123.B0", "hvc1.2.4.L153.B0", "hvc1.2.4.L183.B0"] },
    { codec: "av1", profiles: ["Main"], bitDepth: 8, identifiers: ["av01.0.09M.08", "av01.0.13M.08", "av01.0.17M.08"] },
    { codec: "av1", profiles: ["Main"], bitDepth: 10, identifiers: ["av01.0.09M.10", "av01.0.13M.10", "av01.0.17M.10"] },
    { codec: "vp9", profiles: ["Profile 0"], bitDepth: 8, identifiers: ["vp09.00.41.08", "vp09.00.51.08", "vp09.00.61.08"] },
    { codec: "vp9", profiles: ["Profile 2"], bitDepth: 10, identifiers: ["vp09.02.41.10", "vp09.02.51.10", "vp09.02.61.10"] },
    { codec: "vp8", profiles: ["0", "1", "2", "3"], bitDepth: 8, identifiers: ["vp8", "vp8", "vp8"] },
];
const DOLBY_VISION_PROFILE_5 = "dvh1.05.06";

const audioProbes: { codec: string; identifier: string; maxChannels: number }[] = [
    { codec: "aac", identifier: "mp4a.40.2", maxChannels: 8 },
    { codec: "ac3", identifier: "ac-3", maxChannels: 6 },
    { codec: "eac3", identifier: "ec-3", maxChannels: 8 },
    { codec: "dts", identifier: "dtsc", maxChannels: 8 },
    { codec: "flac", identifier: "flac", maxChannels: 8 },
    { codec: "opus", identifier: "opus", maxChannels: 8 },
    { codec: "vorbis", identifier: "vorbis", maxChannels: 8 },
    { codec: "mp3", identifier: "mp3", maxChannels: 2 },
];

const containers = [
    { container: "mp4", mimeType: "video/mp4" },
    { container: "webm", mimeType: "video/webm" },
    { container: "matroska", mimeType: "video/x-matroska" },
];

/** Receives the identifier of a codec */
type IsSupported = (identifier: string) => boolean;

function probeVideo(isSupported: IsSupported): GQLDeviceVideoCodecInput[] {
    const dolbyVisionProfiles = isSupported(DOLBY_VISION_PROFILE_5) ? [5] : [];
    return videoProbes.flatMap(({ codec, profiles, bitDepth, identifiers }) => {
        const level = identifiers.findLastIndex(isSupported);
        return level === -1
            ? []
            : [{ codec, profiles, maxBitDepth: bitDepth, ...resolutions[level], dolbyVisionProfiles: codec === "hevc" ? dolbyVisionProfiles : [] }];
    });
}

function probeAudio(isSupported: IsSupported): GQLDeviceAudioCodecInput[] {
    return audioProbes.filter(({ identifier }) => isSupported(identifier)).map(({ codec, maxChannels }) => ({ codec, maxChannels }));
}

function getOutputChannels(): number {
    try {
        const context = new AudioContext();
        const { maxChannelCount } = context.destination;
        void context.close();
        return Math.max(maxChannelCount, 2);
    } catch {
        return 2;
    }
}

function detectHlsSupport(video: HTMLVideoElement): HlsSupport {
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
        return "native";
    }
    return "MediaSource" in window || "ManagedMediaSource" in window ? "mediaSource" : null;
}

function isMediaSourceTypeSupported(type: string): boolean {
    const mediaSource = (window as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource ?? window.MediaSource;
    return mediaSource.isTypeSupported(type);
}

/** Asks the browser what it can play. Does not depend on its name or version. */
export function detectDevice(): Device {
    const video = document.createElement("video");
    const canPlayFile = (mimeType: string) => (identifier: string) => video.canPlayType(`${mimeType}; codecs="${identifier}"`) !== "";
    const hlsSupport = detectHlsSupport(video);
    const canPlaySegment =
        hlsSupport === "mediaSource"
            ? (identifier: string) => isMediaSourceTypeSupported(`video/mp4; codecs="${identifier}"`)
            : canPlayFile("video/mp4");

    return {
        hlsSupport,
        capabilities: {
            files: containers
                .map(({ container, mimeType }) => {
                    const isSupported = canPlayFile(mimeType);
                    return { container, video: probeVideo(isSupported), audio: probeAudio(isSupported) };
                })
                .filter((format) => format.video.length > 0),
            hls: hlsSupport ? { video: probeVideo(canPlaySegment), audio: probeAudio(canPlaySegment) } : null,
            outputChannels: getOutputChannels(),
            canSelectAudioTrack: "audioTracks" in video,
        },
    };
}
