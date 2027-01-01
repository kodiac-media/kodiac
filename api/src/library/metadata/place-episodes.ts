import type { SeasonEpisodeCount } from "../entities/title.entity";

export interface EpisodePlace {
    season: number;
    episode: number;
}

/** Files without a season are numbered across all seasons, which is common for anime: episode 30 can be episode 5 of season 2. */
export function placeEpisode({ season, episode }: { season?: number | null; episode: number }, counts: SeasonEpisodeCount[]): EpisodePlace {
    if (season !== null && season !== undefined) {
        return { season, episode };
    }

    const seasons = counts.filter((count) => count.season > 0).sort((a, b) => a.season - b.season);
    let remaining = episode;
    for (const [index, { season, episodes }] of seasons.entries()) {
        const isLast = index === seasons.length - 1;
        if (remaining <= episodes || isLast) {
            return { season, episode: remaining };
        }
        remaining -= episodes;
    }
    return { season: 1, episode };
}
