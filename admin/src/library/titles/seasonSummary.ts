interface Episode {
    files: { id: string; size: number }[];
}

export function getSeasonSize(episodes: Episode[]): number {
    // A file can contain several episodes
    const sizes = new Map(episodes.flatMap(({ files }) => files.map(({ id, size }) => [id, size])));
    return [...sizes.values()].reduce((sum, size) => sum + size, 0);
}
