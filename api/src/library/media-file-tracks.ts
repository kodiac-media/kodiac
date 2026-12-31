import type { MediaFile } from "./entities/media-file.entity";

/** Changes to the tracks that exist only in Kodiac, the file itself stays the same. The numbers are the indexes of the streams. */
export interface TrackSettings {
    /** Without it, the file decides */
    defaultAudio?: number;
    /** Without it, the file decides. `null` stands for no subtitles. */
    defaultSubtitle?: number | null;
    hidden?: number[];
}

type FileWithTracks = Pick<MediaFile, "audioStreams" | "subtitleStreams" | "trackSettings">;

export function isTrackHidden({ trackSettings }: FileWithTracks, index: number): boolean {
    return trackSettings.hidden?.includes(index) ?? false;
}

/** Many files mark several tracks as default. Players use the first one. */
export function getDefaultAudioIndex(file: FileWithTracks): number | undefined {
    const visible = file.audioStreams.filter(({ index }) => !isTrackHidden(file, index));
    const track = visible.find(({ index }) => index === file.trackSettings.defaultAudio) ?? visible.find(({ isDefault }) => isDefault);
    return (track ?? visible.at(0) ?? file.audioStreams.at(0))?.index;
}

/** Returns `undefined` if no subtitles are shown by default. */
export function getDefaultSubtitleIndex(file: FileWithTracks): number | undefined {
    const { defaultSubtitle } = file.trackSettings;
    if (defaultSubtitle === null) {
        return undefined;
    }
    const visible = file.subtitleStreams.filter(({ index }) => !isTrackHidden(file, index));
    return (visible.find(({ index }) => index === defaultSubtitle) ?? visible.find(({ isDefault }) => isDefault))?.index;
}

/** Returns `false` if the file has no such track. */
export function setDefaultTrack(file: FileWithTracks, index: number): boolean {
    const isAudio = file.audioStreams.some((stream) => stream.index === index);
    if (!isAudio && !file.subtitleStreams.some((stream) => stream.index === index)) {
        return false;
    }
    file.trackSettings = {
        ...file.trackSettings,
        [isAudio ? "defaultAudio" : "defaultSubtitle"]: index,
        hidden: file.trackSettings.hidden?.filter((hiddenIndex) => hiddenIndex !== index),
    };
    return true;
}

/** Returns `false` if the file has no such track, or if it is the last audio track that is not hidden. */
export function setTrackHidden(file: FileWithTracks, index: number, isHidden: boolean): boolean {
    if (![...file.audioStreams, ...file.subtitleStreams].some((stream) => stream.index === index)) {
        return false;
    }
    const others = file.trackSettings.hidden?.filter((hiddenIndex) => hiddenIndex !== index) ?? [];
    const hidden = isHidden ? [...others, index] : others;
    if (isHidden && file.audioStreams.length > 0 && file.audioStreams.every((stream) => hidden.includes(stream.index))) {
        return false;
    }
    file.trackSettings = { ...file.trackSettings, hidden };
    return true;
}

/** Whether settings for the tracks of one file also fit the other one. */
export function hasSameTracks(a: Omit<FileWithTracks, "trackSettings">, b: Omit<FileWithTracks, "trackSettings">): boolean {
    const describe = ({ audioStreams, subtitleStreams }: Omit<FileWithTracks, "trackSettings">) =>
        JSON.stringify(
            [audioStreams, subtitleStreams].map((streams) => streams.map(({ index, codec, language, title }) => [index, codec, language, title])),
        );
    return describe(a) === describe(b);
}
