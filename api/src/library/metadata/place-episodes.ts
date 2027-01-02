import type { SeasonEpisodeCount } from "../entities/title.entity";

export interface EpisodePlace {
    season: number;
    episode: number;
}

export interface NumberedFile {
    season?: number | null;
    episodes: number[];
}

/** Returns the episodes of each file in the seasons of the metadata source, in the order of `files`. `previous` are their current ones. */
export function placeEpisodes(files: NumberedFile[], counts: SeasonEpisodeCount[], previous: EpisodePlace[][] = []): EpisodePlace[][] {
    const isContinuous = hasContinuousNumbers(files, counts, previous);
    const firstNumbers = new Map(getRanges(files).map(({ season, first }) => [season, first]));
    return files.map(({ season, episodes }) => {
        // Specials always have their own numbers
        if (season == null || (isContinuous && season !== 0)) {
            return episodes.map((episode) => placeContinuousEpisode(episode, counts));
        }
        // Only the metadata source continues its numbers, the files start again in every season
        const firstNumber = counts.find((count) => count.season === season)?.firstNumber ?? 1;
        const offset = (firstNumbers.get(season) ?? firstNumber) < firstNumber ? firstNumber - 1 : 0;
        return episodes.map((episode) => ({ season, episode: episode + offset }));
    });
}

/**
 * Files can have a season although their numbers continue across all seasons, for example episode 20 in the folder of season 2
 * or all episodes as season 1. Returns `false` if the numbers fit into the seasons of the metadata source, or if neither the last
 * file is the end of a season nor the seasons of the files start at the same episodes: then the files can count differently, and a
 * wrong episode is worse than an unknown one. Files that were already converted stay so, because the last season of a running series
 * is rarely complete.
 */
export function hasContinuousNumbers(files: NumberedFile[], counts: SeasonEpisodeCount[], previous: EpisodePlace[][] = []): boolean {
    const known = getRegularSeasons(counts);
    const ranges = getRanges(files);
    const fits = ranges.every(({ season, last }) => {
        const count = known.find((candidate) => candidate.season === season);
        return count && last < (count.firstNumber ?? 1) + count.episodes;
    });
    const wasContinuous = isPlacedContinuously(files, counts, previous);
    if (
        known.length === 0 ||
        fits ||
        !(wasContinuous || continuesNumbers(known) || endsWithSeason(ranges, known) || startsWithSeasons(ranges, known))
    ) {
        return false;
    }

    if (ranges.length === 1) {
        const [{ season, first, last }] = ranges;
        if (season > 1) {
            const previous = known.filter((count) => count.season < season).reduce((sum, { episodes }) => sum + episodes, 0);
            return previous > 0 && first > previous;
        }
        // A few more episodes are bonus episodes that the metadata source does not know
        return known.length > 1 && known[0].season === 1 && (wasContinuous || last >= known[0].episodes + known[1].episodes / 2);
    }
    return ranges.every(({ first }, index) => index === 0 || first > ranges[index - 1].last);
}

function endsWithSeason(ranges: { last: number }[], known: SeasonEpisodeCount[]): boolean {
    const lastNumber = Math.max(...ranges.map(({ last }) => last));
    let end = 0;
    return known.some(({ episodes }) => (end += episodes) === lastNumber);
}

/** Returns whether each season of the files after the first one begins where the one of the metadata source does. */
function startsWithSeasons(ranges: { season: number; first: number }[], known: SeasonEpisodeCount[]): boolean {
    const later = ranges.filter(({ season }) => season > 1);
    return (
        later.length > 0 &&
        later.every(({ season, first }) => {
            const before = known.filter((count) => count.season < season).reduce((sum, { episodes }) => sum + episodes, 0);
            return before > 0 && first === before + 1;
        })
    );
}

/** Only files for which it makes a difference count. */
function isPlacedContinuously(files: NumberedFile[], counts: SeasonEpisodeCount[], previous: EpisodePlace[][]): boolean {
    const converted = files.flatMap(({ season, episodes }, index) => {
        const [episode] = episodes;
        const [before] = previous[index] ?? [];
        const place = episode === undefined ? undefined : placeContinuousEpisode(episode, counts);
        return season && before && place && (place.season !== season || place.episode !== episode)
            ? [before.season === place.season && before.episode === place.episode]
            : [];
    });
    return converted.length > 0 && converted.every(Boolean);
}

/** Returns whether the metadata source itself numbers the episodes across all seasons. */
function continuesNumbers(seasons: SeasonEpisodeCount[]): boolean {
    return seasons.length > 1 && seasons.every(({ firstNumber = 1 }, index) => index === 0 || firstNumber > (seasons[index - 1].firstNumber ?? 1));
}

/** Without a season, which is common for anime, episode 30 can be episode 5 of season 2. */
function placeContinuousEpisode(episode: number, counts: SeasonEpisodeCount[]): EpisodePlace {
    const seasons = getRegularSeasons(counts);
    if (continuesNumbers(seasons)) {
        // Not with the number of episodes, because the metadata source can leave out some numbers
        return { season: (seasons.findLast(({ firstNumber = 1 }) => firstNumber <= episode) ?? seasons[0]).season, episode };
    }
    let remaining = episode;
    for (const [index, { season, episodes, firstNumber = 1 }] of seasons.entries()) {
        const isLast = index === seasons.length - 1;
        if (remaining <= episodes || isLast) {
            return { season, episode: firstNumber - 1 + remaining };
        }
        remaining -= episodes;
    }
    return { season: 1, episode };
}

function getRegularSeasons(counts: SeasonEpisodeCount[]): SeasonEpisodeCount[] {
    return counts.filter(({ season }) => season > 0).sort((a, b) => a.season - b.season);
}

/** Returns the lowest and highest number in each season, without specials. */
function getRanges(files: NumberedFile[]): { season: number; first: number; last: number }[] {
    const numbers = new Map<number, number[]>();
    for (const { season, episodes } of files) {
        if (season && episodes.length > 0) {
            numbers.set(season, [...(numbers.get(season) ?? []), ...episodes]);
        }
    }
    return [...numbers]
        .map(([season, episodes]) => ({
            season,
            first: episodes.reduce((a, b) => Math.min(a, b)),
            last: episodes.reduce((a, b) => Math.max(a, b)),
        }))
        .sort((a, b) => a.season - b.season);
}
