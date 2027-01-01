import type { MediaFile } from "./entities/media-file.entity";

/** In minutes. The metadata source is often wrong, but the length of a file with several episodes says nothing about a single one. */
export function getEpisodeRuntime(
    files: Pick<MediaFile, "durationMs" | "detectedEpisodes">[],
    metadataRuntime: number | null | undefined,
): number | null {
    const file = files.find(({ durationMs, detectedEpisodes }) => durationMs && detectedEpisodes.length <= 1);
    return file?.durationMs ? Math.max(Math.round(file.durationMs / 60_000), 1) : (metadataRuntime ?? null);
}
