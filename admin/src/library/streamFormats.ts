const codecNames: Record<string, string> = {
    aac: "AAC",
    ac3: "AC-3",
    ass: "ASS",
    av1: "AV1",
    dts: "DTS",
    dvb_subtitle: "DVB",
    dvd_subtitle: "VobSub",
    eac3: "E-AC-3",
    flac: "FLAC",
    h264: "H.264",
    hdmv_pgs_subtitle: "PGS",
    hevc: "HEVC",
    mov_text: "TX3G",
    mp3: "MP3",
    mpeg2video: "MPEG-2",
    mpeg4: "MPEG-4",
    opus: "Opus",
    subrip: "SRT",
    truehd: "TrueHD",
    vc1: "VC-1",
    vorbis: "Vorbis",
    vp9: "VP9",
    webvtt: "WebVTT",
};

export function getCodecName(codec: string): string {
    return codecNames[codec] ?? codec.toUpperCase();
}

const channelNames: Record<number, string> = { 1: "Mono", 2: "Stereo", 6: "5.1", 7: "6.1", 8: "7.1" };

export function getChannelName(channels: number): string {
    return channelNames[channels] ?? String(channels);
}

const containerNames: Record<string, string> = { avi: "AVI", matroska: "Matroska", mov: "MP4", mpegts: "MPEG-TS" };

/** ffprobe lists all names of a format, for example `matroska,webm`. */
export function getContainerName(container: string): string {
    const [name] = container.split(",");
    return containerNames[name] ?? name.toUpperCase();
}

/** For example `2:08:14` */
export function formatDuration(durationMs: number): string {
    const seconds = Math.round(durationMs / 1000);
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}
