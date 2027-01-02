import type { EpisodeOrder, SeasonEpisodeCount } from "../entities/title.entity";
import type { EpisodePlace, NumberedFile } from "./place-episodes";

export interface OrderedFile extends NumberedFile {
    durationMs?: number | null;
}

export interface EpisodeLength extends EpisodePlace {
    runtimeMinutes?: number | null;
}

const MINUTE_MS = 60_000;
/** Runtimes of the metadata source are not exact, and files can have a longer opening or no credits. */
export const MAX_LENGTH_RATIO = 1.4;
export const MIN_LENGTH_DIFFERENCE = 6;
/** Shorter files are incomplete, which says nothing about their number. */
const MIN_COMPLETE_RATIO = 0.5;
const MIN_DOUBLE_RATIO = 1.8;
/** A single file can also be wrong itself. */
const MIN_IMPROVEMENT = 2;

/** Returns `undefined` if the order does not contain the number. */
export function placeInOrder({ season, episodes }: NumberedFile, { isContinuous, seasons }: EpisodeOrder): EpisodePlace[] | undefined {
    // Specials always have their own numbers
    if (season === 0) {
        return undefined;
    }
    const ordered = isContinuous ? seasons.flatMap((part) => part.episodes) : (seasons.find(({ number }) => number === season)?.episodes ?? []);
    const places = episodes.flatMap((episode) => ordered[episode - 1] ?? []);
    return episodes.length > 0 && places.length === episodes.length ? places : undefined;
}

/**
 * Returns the episodes of a file that the order does not contain, for example the first one of a new season. `places` are the ones
 * without the order. If they belong to other files there, the file stays visible behind the known episodes.
 */
export function placeOutsideOrder(places: EpisodePlace[], { seasons }: EpisodeOrder, counts: SeasonEpisodeCount[]): EpisodePlace[] {
    const ordered = new Set(seasons.flatMap(({ episodes }) => episodes.map(({ season, episode }) => `${season}x${episode}`)));
    if (!places.some(({ season, episode }) => ordered.has(`${season}x${episode}`))) {
        return places;
    }
    return places.map(({ season, episode }) => {
        const { firstNumber = 1, episodes = 0 } = counts.find((count) => count.season === season) ?? {};
        return { season, episode: firstNumber - 1 + episodes + episode };
    });
}

/** Returns whether the episodes of a file exist and are about as long as the file. A file without a number has none. */
export function isFitting(places: EpisodePlace[], durationMs: number | null | undefined, lengths: EpisodeLength[]): boolean {
    const found = places.map((place) => lengths.find(({ season, episode }) => season === place.season && episode === place.episode));
    if (found.includes(undefined)) {
        return false;
    }
    const minutes = (durationMs ?? 0) / MINUTE_MS;
    const expected = found.reduce((sum, length) => sum + (length?.runtimeMinutes ?? 0), 0);
    if (found.length === 0 || !found.every((length) => length?.runtimeMinutes) || minutes < expected * MIN_COMPLETE_RATIO) {
        return true;
    }
    const isSimilar = Math.max(minutes, expected) / Math.min(minutes, expected) <= MAX_LENGTH_RATIO;
    return isSimilar || Math.abs(minutes - expected) <= MIN_LENGTH_DIFFERENCE;
}

/**
 * Finds the order that the numbers of the files follow, for example the one of an international version with more episodes. It has
 * to be exactly as long as the files and more of them have to fit than in `places`, their current ones. Returns `null` if no order
 * is better, or if several ones are equally good but different, because a wrong episode is worse than an unknown one. Keeps
 * `previous` if it is still one of the best, or if only the length does not match anymore, for example because the last file was deleted.
 */
export function pickEpisodeOrder(
    files: OrderedFile[],
    places: EpisodePlace[][],
    orders: Omit<EpisodeOrder, "isContinuous">[],
    lengths: EpisodeLength[],
    previous?: EpisodeOrder | null,
): EpisodeOrder | null {
    const regular = files.map((file, index) => ({ file, place: places[index] })).filter(({ file }) => file.season !== 0 && file.episodes.length > 0);
    const countMisfits = (getPlaces: (entry: (typeof regular)[number]) => EpisodePlace[] | undefined) =>
        regular.filter((entry) => {
            const found = getPlaces(entry);
            return !found || !isFitting(found, entry.file.durationMs, lengths);
        }).length;

    const maxMisfits = countMisfits(({ place }) => place) - MIN_IMPROVEMENT;
    const fittingOrders = orders
        .flatMap(({ name, seasons }) => [true, false].map((isContinuous) => ({ name, seasons, isContinuous })))
        .filter((order) => isAsLongAsFiles(order, files));
    const getResult = (order: EpisodeOrder) => JSON.stringify(regular.map(({ file }) => placeInOrder(file, order)));
    const candidates = (fittingOrders.length === 0 && previous ? [previous] : fittingOrders)
        .filter(({ isContinuous }) => !isContinuous || canBeContinuous(files, lengths))
        .map((order) => ({ order, misfits: countMisfits(({ file }) => placeInOrder(file, order)), result: getResult(order) }))
        .filter(({ misfits }) => misfits <= maxMisfits);

    const fewest = Math.min(...candidates.map(({ misfits }) => misfits));
    const best = Map.groupBy(
        candidates.filter(({ misfits }) => misfits === fewest),
        ({ result }) => result,
    );
    const [same] = (previous && best.get(getResult(previous))) || [];
    if (same) {
        return same.order;
    }
    // An order with a single season fits as a continuous one too, but is still only one entry
    const countEntries = (group: typeof candidates = []) => new Set(group.map(({ order }) => order.seasons)).size;
    const [first, second] = [...best.values()].sort((a, b) => countEntries(b) - countEntries(a));
    return countEntries(first) > countEntries(second) ? first[0].order : null;
}

/**
 * Returns the numbers across all seasons of the metadata source up to the last file, with two numbers for episodes that are twice
 * as long as the others. They were sold in two parts. The last episodes can be missing if they are in `assigned`, because their
 * files have been assigned manually.
 */
export function createContinuousOrders(
    files: NumberedFile[],
    lengths: EpisodeLength[],
    assigned: EpisodePlace[],
): Omit<EpisodeOrder, "isContinuous">[] {
    const regular = lengths.filter(({ season }) => season > 0).sort((a, b) => a.season - b.season || a.episode - b.episode);
    const runtimes = regular.flatMap(({ runtimeMinutes }) => runtimeMinutes || []).sort((a, b) => a - b);
    const typicalRuntime = runtimes.at(Math.floor(runtimes.length / 2)) ?? Infinity;
    const isAssigned = (place?: EpisodePlace) => assigned.some(({ season, episode }) => season === place?.season && episode === place.episode);
    const lastNumber = getLastNumber(files);

    const orders = [1, 2].flatMap((parts) =>
        [...new Set(regular.map(({ season }) => season))].flatMap((lastSeason) => {
            const places = regular
                .filter(({ season }) => season <= lastSeason)
                .flatMap(({ season, episode, runtimeMinutes }) =>
                    Array.from({ length: (runtimeMinutes ?? 0) >= typicalRuntime * MIN_DOUBLE_RATIO ? parts : 1 }, () => ({ season, episode })),
                );
            const end = places.findLastIndex((place) => !isAssigned(place)) + 1;
            return end === lastNumber ? [{ name: null, seasons: [{ number: 1, episodes: places.slice(0, end) }] }] : [];
        }),
    );
    // Without long episodes, it makes no difference how many parts they have
    return [...new Map(orders.map((order) => [JSON.stringify(order), order])).values()];
}

/**
 * Files of a later season only continue the numbers if they begin after the previous season. Otherwise, a season with more files than
 * the metadata source has episodes would become the first one.
 */
function canBeContinuous(files: NumberedFile[], lengths: EpisodeLength[]): boolean {
    const numbers = new Map<number, number[]>();
    for (const { season, episodes } of files.filter(({ season, episodes }) => season && episodes.length > 0)) {
        numbers.set(season as number, [...(numbers.get(season as number) ?? []), ...episodes]);
    }
    const ranges = [...numbers]
        .map(([season, all]) => ({ season, first: Math.min(...all), last: Math.max(...all) }))
        .sort((a, b) => a.season - b.season);
    return ranges.every(({ season, first }, index) => {
        const episodesBefore = lengths.filter((length) => length.season > 0 && length.season < season).length;
        return season === 1 || first > episodesBefore || first - 1 === ranges[index - 1]?.last;
    });
}

function isAsLongAsFiles({ isContinuous, seasons }: EpisodeOrder, files: NumberedFile[]): boolean {
    const numbered = files.filter(({ season }) => season !== 0);
    if (isContinuous) {
        const seasonsByNumber = new Map<number, number | null | undefined>();
        const isUnique = numbered.every(({ season, episodes }) =>
            episodes.every((episode) => {
                const isNew = !seasonsByNumber.has(episode) || seasonsByNumber.get(episode) === season;
                seasonsByNumber.set(episode, season);
                return isNew;
            }),
        );
        return isUnique && seasons.reduce((sum, { episodes }) => sum + episodes.length, 0) === getLastNumber(numbered);
    }
    return [...new Set(numbered.map(({ season }) => season))].every((season) => {
        const length = seasons.find(({ number }) => number === season)?.episodes.length;
        return length === getLastNumber(numbered.filter((file) => file.season === season));
    });
}

function getLastNumber(files: NumberedFile[]): number {
    return files
        .filter(({ season }) => season !== 0)
        .flatMap(({ episodes }) => episodes)
        .reduce((a, b) => Math.max(a, b), 0);
}
