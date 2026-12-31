const codecNames: Record<string, string> = {
    aac: "AAC",
    ac3: "Dolby Digital",
    av1: "AV1",
    dts: "DTS",
    eac3: "Dolby Digital Plus",
    h264: "H.264",
    hevc: "H.265 (HEVC)",
    mpeg2video: "MPEG-2",
    mpeg4: "MPEG-4",
    truehd: "Dolby TrueHD",
    vc1: "VC-1",
};

export function getCodecName(codec: string): string {
    return codecNames[codec] ?? codec.toUpperCase();
}

const channelNames: Record<number, string> = { 1: "Mono", 2: "Stereo", 6: "5.1", 7: "6.1", 8: "7.1" };

export function getChannelName(channels: number): string {
    return channelNames[channels] ?? String(channels);
}

/** Returns `null` if the file contains no valid language. */
export function getLanguageName(language: string | null, locale: string): string | null {
    if (!language || language === "und") {
        return null;
    }
    try {
        return new Intl.DisplayNames(locale, { type: "language" }).of(language) ?? null;
    } catch {
        return null;
    }
}
