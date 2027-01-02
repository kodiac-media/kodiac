import type { GQLVideoQuality } from "@src/graphql.generated";

const qualities: GQLVideoQuality[] = ["uhd", "fullHd", "hd", "sd"];

/** In minutes. The episodes have to be one per file, so that files with several episodes count once. */
export function getTotalRuntime(episodes: { fileRuntimeMinutes: number | null; files: unknown[] }[]): number {
    // Missing episodes have a length from the metadata source
    return episodes.filter(({ files }) => files.length > 0).reduce((sum, { fileRuntimeMinutes }) => sum + (fileRuntimeMinutes ?? 0), 0);
}

/** Number of files for each quality, the best one first */
export function countQualities(files: { quality: GQLVideoQuality | null }[]): { quality: GQLVideoQuality; count: number }[] {
    return qualities.map((quality) => ({ quality, count: files.filter((file) => file.quality === quality).length })).filter(({ count }) => count > 0);
}

export function getSeasonSize(episodes: { files: { id: string; size: number }[] }[]): number {
    // A file can contain several episodes
    const sizes = new Map(episodes.flatMap(({ files }) => files.map(({ id, size }) => [id, size])));
    return [...sizes.values()].reduce((sum, size) => sum + size, 0);
}
