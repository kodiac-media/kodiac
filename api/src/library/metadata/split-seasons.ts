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
 * metadata source are split: like the files if they are complete, otherwise at the longest breaks between two episodes.
 * If this is not possible, for example because the metadata source does not know a new season yet, the seasons stay split at
 * `previousStarts`, or the last season of the files is ignored. Nothing is split if the files don't fit into the result.
 */
export function splitSeasons(
    seasons: NumberedSeason[],
    files: { season: number; episode: number }[],
    previousStarts: SourcePlace[] = [],
): SplitSeason[] {
    const unchanged = seasons.map((season) => ({
        ...season,
        metadataNumber: season.number,
        episodes: season.episodes.map((episode) => ({ ...episode, metadataSeason: season.number, metadataNumber: episode.number })),
    }));
    const regular = unchanged.filter(({ number }) => number > 0).sort((a, b) => a.number - b.number);
    const lastNumbers = new Map<number, number>();
    for (const { season, episode } of files.filter(({ season }) => season > 0)) {
        lastNumbers.set(season, Math.max(episode, lastNumbers.get(season) ?? 0));
    }
    if (regular.length === 0) {
        return unchanged;
    }

    const parts = splitForFiles(regular, lastNumbers, previousStarts);
    return parts ? [...unchanged.filter(({ number }) => number === 0), ...parts] : unchanged;
}

function splitForFiles(seasons: SplitSeason[], lastNumbers: ReadonlyMap<number, number>, previousStarts: SourcePlace[]): SplitSeason[] | undefined {
    const lastSeason = Math.max(0, ...lastNumbers.keys());
    const missingSeasons = lastSeason - Math.max(...seasons.map(({ number }) => number));
    if (missingSeasons <= 0) {
        return undefined;
    }
    return (
        splitLikeFiles(seasons, lastNumbers) ??
        splitAtBreaks(seasons, lastNumbers, missingSeasons) ??
        splitLikeBefore(seasons, lastNumbers, previousStarts) ??
        splitForFiles(seasons, new Map([...lastNumbers].filter(([season]) => season !== lastSeason)), [])
    );
}

/** The last seasons of the files can be missing. */
function splitLikeBefore(seasons: SplitSeason[], lastNumbers: ReadonlyMap<number, number>, previousStarts: SourcePlace[]): SplitSeason[] | undefined {
    const isStart = ({ metadataSeason, metadataNumber }: SourcePlace) =>
        previousStarts.some((start) => start.metadataSeason === metadataSeason && start.metadataNumber === metadataNumber);
    const parts = split(seasons, new Set(seasons.flatMap(({ episodes }) => episodes).filter(isStart)));
    const isFitting = fits(parts, new Map([...lastNumbers].filter(([season]) => season <= parts.length)));
    return parts.length > seasons.length && isFitting ? parts : undefined;
}

/** Only possible if the seasons of the files together are exactly as long as one or more seasons of the metadata source. */
function splitLikeFiles(seasons: SplitSeason[], lastNumbers: ReadonlyMap<number, number>): SplitSeason[] | undefined {
    const lengths = Array.from({ length: Math.max(...lastNumbers.keys()) }, (_, index) => lastNumbers.get(index + 1) ?? 0);
    const ends = getEnds(lengths);
    const total = ends.at(-1) ?? 0;
    if (lengths.includes(0) || !getEnds(seasons.map(({ episodes }) => episodes.length)).includes(total)) {
        return undefined;
    }
    const episodes = seasons.flatMap((season) => season.episodes);
    const parts = split(seasons, new Set(ends.slice(0, -1).map((end) => episodes[end])));
    return fits(parts, lastNumbers) ? parts : undefined;
}

/** There can be more breaks than necessary. Prefers the split in which the most seasons are as long as those of the files. */
function splitAtBreaks(seasons: SplitSeason[], lastNumbers: ReadonlyMap<number, number>, missingSeasons: number): SplitSeason[] | undefined {
    const breaks = seasons
        .flatMap(({ episodes }) => episodes.slice(1).map((episode, index) => ({ episode, days: getDays(episodes[index].airDate, episode.airDate) })))
        .filter(({ days }) => days >= MIN_BREAK_DAYS)
        .sort((a, b) => b.days - a.days)
        .map(({ episode }) => episode);
    const getCompleteSeasons = (parts: SplitSeason[]) => parts.filter(({ number, episodes }) => lastNumbers.get(number) === episodes.length).length;

    return Array.from({ length: Math.max(0, breaks.length - missingSeasons + 1) }, (_, index) =>
        split(seasons, new Set(breaks.slice(0, missingSeasons + index))),
    )
        .filter((parts) => fits(parts, lastNumbers))
        .sort((a, b) => getCompleteSeasons(b) - getCompleteSeasons(a))
        .at(0);
}

function split(seasons: SplitSeason[], firstEpisodes: ReadonlySet<SplitSeason["episodes"][number]>): SplitSeason[] {
    return seasons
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
}

function fits(parts: SplitSeason[], lastNumbers: ReadonlyMap<number, number>): boolean {
    return [...lastNumbers].every(([season, lastNumber]) => lastNumber <= (parts[season - 1]?.episodes.length ?? 0));
}

/** Returns the number of episodes up to the end of each season. */
function getEnds(lengths: number[]): number[] {
    return lengths.map((_, index) => lengths.slice(0, index + 1).reduce((sum, length) => sum + length, 0));
}

function getDays(from: string | null, to: string | null): number {
    return from && to ? (Date.parse(to) - Date.parse(from)) / DAY_MS : 0;
}
