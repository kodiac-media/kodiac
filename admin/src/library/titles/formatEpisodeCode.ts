/** For example `S01E02` */
export function formatEpisodeCode(season: number, episode: number): string {
    return `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
}
