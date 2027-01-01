import type { SeasonMetadata } from "./metadata-provider";

type SourceEpisode = SeasonMetadata["episodes"][number];

/** Place of an episode in the metadata source */
interface SourcePlace {
    metadataSeason: number;
    metadataNumber: number;
}

export interface NumberedSeason extends SeasonMetadata {
    number: number;
}

export interface SplitSeason extends Omit<SeasonMetadata, "episodes"> {
    number: number;
    /** Number of the season in the metadata source */
    metadataNumber: number;
    episodes: (SourceEpisode & SourcePlace)[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Shorter breaks also occur inside of a season. */
const MIN_BREAK_DAYS = 60;

/**
 * TMDB often has a single season for anime that is sold as several ones. If the files have more seasons, the seasons of the
 * metadata source are split at the longest breaks between two episodes. Nothing is split if the files don't fit into the result.
 */
export function splitSeasons(seasons: NumberedSeason[], files: { season: number; episode: number }[]): SplitSeason[] {
    const unchanged = seasons.map((season) => ({
        ...season,
        metadataNumber: season.number,
        episodes: season.episodes.map((episode) => ({ ...episode, metadataSeason: season.number, metadataNumber: episode.number })),
    }));
    const regular = unchanged.filter(({ number }) => number > 0).sort((a, b) => a.number - b.number);
    const missingSeasons = Math.max(0, ...files.map(({ season }) => season)) - Math.max(0, ...regular.map(({ number }) => number));
    if (regular.length === 0 || missingSeasons <= 0) {
        return unchanged;
    }

    const breaks = regular
        .flatMap(({ episodes }) => episodes.slice(1).map((episode, index) => ({ episode, days: getDays(episodes[index].airDate, episode.airDate) })))
        .filter(({ days }) => days >= MIN_BREAK_DAYS)
        .sort((a, b) => b.days - a.days)
        .slice(0, missingSeasons);
    if (breaks.length < missingSeasons) {
        return unchanged;
    }

    const firstEpisodes = new Set(breaks.map(({ episode }) => episode));
    const parts = regular
        .flatMap((season) =>
            season.episodes.reduce<SplitSeason[]>((result, episode) => {
                const current = result.at(-1);
                if (!current || firstEpisodes.has(episode)) {
                    result.push({ ...season, episodes: [{ ...episode, number: 1 }] });
                } else {
                    current.episodes.push({ ...episode, number: current.episodes.length + 1 });
                }
                return result;
            }, []),
        )
        .map((season, index) => ({ ...season, number: index + 1 }));

    const doFilesFit = files.filter(({ season }) => season > 0).every(({ season, episode }) => episode <= (parts[season - 1]?.episodes.length ?? 0));
    return doFilesFit ? [...unchanged.filter(({ number }) => number === 0), ...parts] : unchanged;
}

function getDays(from: string | null, to: string | null): number {
    return from && to ? (Date.parse(to) - Date.parse(from)) / DAY_MS : 0;
}
