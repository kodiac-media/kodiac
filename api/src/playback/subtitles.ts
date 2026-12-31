import type { MediaFile } from "@src/library/entities/media-file.entity";
import { getDefaultSubtitleIndex, isTrackHidden } from "@src/library/media-file-tracks";

type FileWithSubtitles = Pick<MediaFile, "audioStreams" | "subtitleStreams" | "trackSettings">;

/** Codecs that the media service converts to WebVTT. Subtitles that consist of images are not supported yet. */
const textCodecs = new Set(["ass", "mov_text", "ssa", "subrip", "text", "webvtt"]);

export function getPlayableSubtitles(file: FileWithSubtitles): FileWithSubtitles["subtitleStreams"] {
    return file.subtitleStreams.filter(({ index, codec }) => textCodecs.has(codec) && !isTrackHidden(file, index));
}

/** If the default track consists of images, a text in the same language replaces it. */
export function getPlayableDefaultSubtitleIndex(file: FileWithSubtitles): number | undefined {
    const defaultIndex = getDefaultSubtitleIndex(file);
    const defaultTrack = file.subtitleStreams.find(({ index }) => index === defaultIndex);
    if (!defaultTrack) {
        return undefined;
    }
    const playable = getPlayableSubtitles(file);
    const track =
        playable.find(({ index }) => index === defaultIndex) ??
        playable.find(({ language, isForced }) => language && language === defaultTrack.language && isForced === defaultTrack.isForced);
    return track?.index;
}
