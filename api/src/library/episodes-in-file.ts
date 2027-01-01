interface NumberedEpisode {
    id: string;
    number: number;
    season: { id: string };
}

interface File<Episode> {
    episodes: Iterable<Episode>;
}

/** Returns the episodes of the season that are played together with this one, also itself. A file with only this episode is preferred. */
export function getEpisodesInFile<Episode extends NumberedEpisode>(episode: Episode, files: File<Episode>[]): Episode[] {
    const [smallest] = files
        .map(({ episodes }) => [...episodes].filter(({ season }) => season.id === episode.season.id))
        .sort((a, b) => a.length - b.length);
    return smallest ? smallest.sort((a, b) => a.number - b.number) : [episode];
}

/** Clients show a file with several episodes only once, at its first episode. */
export function isFirstInFile<Episode extends NumberedEpisode>(episode: Episode, files: File<Episode>[]): boolean {
    return getEpisodesInFile(episode, files)[0].id === episode.id;
}
