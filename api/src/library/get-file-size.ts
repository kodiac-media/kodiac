interface File {
    id: string;
    size: number;
}

/** In bytes. Counts a file with several episodes only once. */
export function getFileSize(episodes: { files: Iterable<File> }[]): number {
    const sizes = new Map(episodes.flatMap(({ files }) => [...files].map(({ id, size }) => [id, size])));
    return [...sizes.values()].reduce((sum, size) => sum + size, 0);
}
