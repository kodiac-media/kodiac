interface Episode {
    airDate: string | null;
    files: { id: string; size: number }[];
}

/** Year in which the season started */
export function getSeasonYear(episodes: Pick<Episode, "airDate">[]): string | undefined {
    return episodes.find(({ airDate }) => airDate)?.airDate?.slice(0, 4);
}

export function getSeasonSize(episodes: Pick<Episode, "files">[]): number {
    // A file can contain several episodes
    const sizes = new Map(episodes.flatMap(({ files }) => files.map(({ id, size }) => [id, size])));
    return [...sizes.values()].reduce((sum, size) => sum + size, 0);
}
