import type { MediaFile } from "./entities/media-file.entity";

type File = Pick<MediaFile, "durationMs"> & { episodes: { length: number } };

/** In minutes. The metadata source is often wrong, but the length of a file with several episodes says nothing about a single one. */
export function getEpisodeRuntime(files: File[], metadataRuntime: number | null | undefined): number | null {
    const file = files.find(({ durationMs, episodes }) => durationMs && episodes.length <= 1);
    return file?.durationMs ? toMinutes(file.durationMs) : (metadataRuntime ?? null);
}

/** In minutes, for all episodes that are played together. */
export function getFileRuntime(files: File[], episodes: { runtimeMinutes?: number | null }[]): number | null {
    const [file] = files.filter(({ durationMs }) => durationMs).sort((a, b) => a.episodes.length - b.episodes.length);
    return file?.durationMs ? toMinutes(file.durationMs) : episodes.reduce((sum, { runtimeMinutes }) => sum + (runtimeMinutes ?? 0), 0) || null;
}

function toMinutes(durationMs: number): number {
    return Math.max(Math.round(durationMs / 60_000), 1);
}
