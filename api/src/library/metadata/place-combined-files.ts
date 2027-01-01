import { findEpisodesByName } from "./find-episodes-by-name";
import type { EpisodePlace } from "./place-episodes";

export interface NumberedFile {
    path: string;
    season: number;
    /** Number of the episode in the file name */
    number: number;
    /** For example `S01E01-E02` */
    hasSeveralNumbers?: boolean;
    durationMs?: number | null;
}

export interface KnownEpisode {
    season: number;
    number: number;
    airDate?: string | null;
    runtimeMinutes?: number | null;
    /** In all languages */
    names: string[];
}

const MINUTE_MS = 60_000;
/** A file with two episodes is at least this much longer than a single one. */
const MIN_COMBINED_RATIO = 1.5;
const MAX_LENGTH_DIFFERENCE = 0.3;
/** Runtimes of the metadata source are not always right. */
const MIN_FITTING_SHARE = 0.8;

/**
 * Finds the episodes of files that contain several ones, although their name has only one number: some series consist of short
 * episodes that are broadcast in pairs, and the metadata source numbers each of them. Files that are not in the result keep
 * their number. `assignedFiles` is the number of files in a season that were assigned manually.
 */
export function placeCombinedFiles<File extends NumberedFile>(
    files: File[],
    episodes: KnownEpisode[],
    assignedFiles: ReadonlyMap<number, number> = new Map(),
): Map<File, EpisodePlace[]> {
    const sorted = episodes.toSorted((a, b) => a.season - b.season || a.number - b.number);
    const result = new Map<File, KnownEpisode[]>();
    const places = new Map<File, EpisodePlace[]>();

    const seasons = [...new Set(files.map(({ season }) => season))].map((season) => {
        const ofSeason = sorted.filter((episode) => episode.season === season);
        return { season, files: files.filter((file) => file.season === season), episodes: ofSeason, runtime: getTypicalRuntime(ofSeason) };
    });
    const isCombined = (file: File, runtime: number | undefined) => Boolean(runtime) && getMinutes(file) >= (runtime ?? 0) * MIN_COMBINED_RATIO;

    for (const season of seasons) {
        for (const file of season.files) {
            const found = findEpisodesByName(file, sorted, isCombined(file, season.runtime));
            // Otherwise a file name like `S01E01-E02 - First name` would lose its second episode
            if (found.length > 0 && (!file.hasSeveralNumbers || isSimilarLength(found, getMinutes(file), season.episodes))) {
                result.set(file, found);
            }
        }
    }
    const duplicates = removeDuplicates(result);
    completePairs(result, sorted);

    const named = [...result];
    for (const season of seasons) {
        const slots = findSlots(season.files, season.episodes, assignedFiles.get(season.season) ?? 0);
        // The metadata source can have another order than the files, then their numbers say nothing
        const isSameOrder = season.files.every((file) => {
            const found = result.get(file);
            return !found || !slots || found.every((episode) => slots[file.number - 1]?.includes(episode));
        });
        const lastNumber = season.episodes.at(-1)?.number ?? 0;
        const unknownFiles: File[] = [];
        for (const file of season.files.filter((candidate) => !result.has(candidate) && !candidate.hasSeveralNumbers)) {
            const slot = isSameOrder ? slots?.[file.number - 1] : undefined;
            const isTaken = named.some(
                ([other, found]) =>
                    (other.season !== file.season || other.number !== file.number) &&
                    found.some((episode) => episode.season === file.season && episode.number === file.number),
            );
            if (slot) {
                result.set(file, slot);
            } else if (slots && isSameOrder) {
                places.set(file, [{ season: file.season, episode: lastNumber + file.number - slots.length }]);
            } else if (slots || isTaken || duplicates.has(file)) {
                unknownFiles.push(file);
            }
        }

        const remaining = unknownFiles.length === 1 ? findOnlyGap(unknownFiles[0], season.episodes, [...result.values()].flat()) : undefined;
        for (const file of unknownFiles) {
            if (remaining) {
                result.set(file, remaining);
            } else {
                // Behind the known episodes, the file stays visible and does not hide behind another one
                places.set(file, [{ season: file.season, episode: lastNumber + file.number }]);
            }
        }
    }

    for (const [file, found] of result) {
        places.set(
            file,
            found.map(({ season, number }) => ({ season, episode: number })),
        );
    }
    return places;
}

/**
 * Removes files with the names of episodes that another file already has, because one of the file names must be wrong.
 * Several versions of an episode have the same number.
 */
function removeDuplicates<File extends NumberedFile>(result: Map<File, KnownEpisode[]>): Set<File> {
    const getScore = ([file, found]: [File, KnownEpisode[]]) => found.filter(({ season }) => season === file.season).length * 10 + found.length;
    const owners = new Map<KnownEpisode, File>();
    const duplicates = new Set<File>();
    for (const [file, found] of [...result].sort((a, b) => getScore(b) - getScore(a))) {
        const isDuplicate = found.every((episode) => {
            const owner = owners.get(episode);
            return owner && (owner.season !== file.season || owner.number !== file.number);
        });
        if (isDuplicate) {
            duplicates.add(file);
            result.delete(file);
        } else {
            found.filter((episode) => !owners.has(episode)).forEach((episode) => owners.set(episode, file));
        }
    }
    return duplicates;
}

/** Returns the episodes without a file if they are next to each other and as long as the only file that is left. */
function findOnlyGap(file: NumberedFile, episodes: KnownEpisode[], used: KnownEpisode[]): KnownEpisode[] | undefined {
    const today = new Date().toISOString().slice(0, 10);
    const gap = episodes.filter((episode) => episode.airDate && episode.airDate <= today && !used.includes(episode));
    const isConnected = gap.every((episode, index) => index === 0 || episode.number === gap[index - 1].number + 1);
    return gap.length > 0 && isConnected && isSimilarLength(gap, getMinutes(file), episodes) ? gap : undefined;
}

/** If only one name of a pair is known, for example because of another translation, the other episode is from the same day. */
function completePairs(result: Map<NumberedFile, KnownEpisode[]>, episodes: KnownEpisode[]): void {
    const used = new Set([...result.values()].flat());
    for (const [file, found] of result) {
        const length = getMinutes(file);
        if (found.length !== 1 || !length) {
            continue;
        }
        const [episode] = found;
        const ofSeason = episodes.filter(({ season }) => season === episode.season);
        const slot = groupByDate(ofSeason, length).find((candidates) => candidates.includes(episode));
        if (
            slot &&
            slot.length > 1 &&
            slot.every((candidate) => candidate === episode || !used.has(candidate)) &&
            isSimilarLength(slot, length, ofSeason)
        ) {
            result.set(file, slot);
            slot.forEach((candidate) => used.add(candidate));
        }
    }
}

/** Returns the episodes of each file number, or nothing if the files contain single episodes. */
function findSlots(files: NumberedFile[], episodes: KnownEpisode[], assignedFiles: number): KnownEpisode[][] | undefined {
    const typicalRuntime = getTypicalRuntime(episodes);
    const typicalLength = getMedian(files.flatMap((file) => getMinutes(file) || []));
    if (!typicalRuntime || !typicalLength || typicalLength < typicalRuntime * MIN_COMBINED_RATIO) {
        return undefined;
    }

    const isFitting = (slots: KnownEpisode[][]) => {
        const fitting = files.filter((file) => {
            const slot = slots[file.number - 1];
            return slot && isSimilarLength(slot, getMinutes(file), episodes);
        });
        return fitting.length >= files.length * MIN_FITTING_SHARE;
    };

    const byDate = groupByDate(episodes, typicalLength);
    if (isFitting(byDate)) {
        return byDate;
    }
    // The parts were broadcast on different days. Without the dates, a missing file could shift all others, so the count has to match.
    const byLength = group(episodes, typicalLength, () => true);
    const missingFiles = byLength.length - Math.max(...files.map(({ number }) => number));
    return missingFiles >= 0 && missingFiles <= assignedFiles && isFitting(byLength) ? byLength : undefined;
}

function groupByDate(episodes: KnownEpisode[], length: number): KnownEpisode[][] {
    return group(episodes, length, (previous, next) => Boolean(next.airDate) && previous.airDate === next.airDate);
}

/** Joins episodes as long as this brings them closer to the length of a file. */
function group(episodes: KnownEpisode[], length: number, canJoin: (previous: KnownEpisode, next: KnownEpisode) => boolean): KnownEpisode[][] {
    const getDifference = (slot: KnownEpisode[]) => Math.abs(getLength(slot, episodes) - length);
    return episodes.reduce<KnownEpisode[][]>((slots, episode) => {
        const slot = slots.at(-1);
        if (slot && canJoin(slot[slot.length - 1], episode) && getDifference([...slot, episode]) < getDifference(slot)) {
            slot.push(episode);
        } else {
            slots.push([episode]);
        }
        return slots;
    }, []);
}

function isSimilarLength(slot: KnownEpisode[], length: number, episodesOfSeason: KnownEpisode[]): boolean {
    return Math.abs(getLength(slot, episodesOfSeason) - length) <= length * MAX_LENGTH_DIFFERENCE;
}

function getLength(slot: KnownEpisode[], episodesOfSeason: KnownEpisode[]): number {
    const typicalRuntime = getTypicalRuntime(episodesOfSeason) ?? 0;
    return slot.reduce((sum, { runtimeMinutes }) => sum + (runtimeMinutes || typicalRuntime), 0);
}

function getTypicalRuntime(episodes: KnownEpisode[]): number | undefined {
    return getMedian(episodes.flatMap(({ runtimeMinutes }) => runtimeMinutes || []));
}

function getMinutes({ durationMs }: NumberedFile): number {
    return (durationMs ?? 0) / MINUTE_MS;
}

function getMedian(values: number[]): number | undefined {
    return values.toSorted((a, b) => a - b).at(Math.floor(values.length / 2));
}
