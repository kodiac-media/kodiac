import { normalizeName } from "./pick-best-match";
import type { EpisodePlace } from "./place-episodes";

export interface NumberedFile {
    path: string;
    season: number;
    /** Number of the episode in the file name */
    number: number;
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

const NUMBER_IN_NAME = /\bs\d{1,4}[ ._-]*e\d{1,4}(?:v\d)?\b|\b\d{1,2}x\d{2,3}\b/i;
const RELEASE_INFO =
    /[[({]|\b(?:\d{3,4}[pi]|4k|uhd|blu-?ray|b[dr]-?rip|web(?:-?dl|-?rip)?|hdtv|dvd(?:-?rip)?|remux|[xh][ .]?26[45]|hevc|avc|av1|german|english|multi|dual|dl)\b/i;
const NAME_SEPARATOR = /\s-+\s|[/&+,;]|\s(?:and|und)\s/i;
const MIN_NAME_LENGTH = 3;
const MIN_NAME_SHARE = 0.6;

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
    const partlyNamed = new Set<NumberedFile>();
    const places = new Map<File, EpisodePlace[]>();

    const seasons = [...new Set(files.map(({ season }) => season))].map((season) => {
        const ofSeason = sorted.filter((episode) => episode.season === season);
        return { season, files: files.filter((file) => file.season === season), episodes: ofSeason, runtime: getTypicalRuntime(ofSeason) };
    });
    const isCombined = (file: File, runtime: number | undefined) => Boolean(runtime) && getMinutes(file) >= (runtime ?? 0) * MIN_COMBINED_RATIO;

    for (const season of seasons) {
        for (const file of season.files) {
            const { found, isWholeText } = findByName(file, sorted, isCombined(file, season.runtime));
            if (found.length > 0) {
                result.set(file, found);
                if (!isWholeText) {
                    partlyNamed.add(file);
                }
            }
        }
    }
    completePairs(result, partlyNamed, sorted);

    const namedFiles = [...result];
    for (const season of seasons) {
        const slots = findSlots(season.files, season.episodes, assignedFiles.get(season.season) ?? 0);
        // The metadata source can have another order than the files, then their numbers say nothing
        const isSameOrder = season.files.every((file) => {
            const named = result.get(file);
            return !named || !slots || named.every((episode) => slots[file.number - 1]?.includes(episode));
        });
        const lastNumber = season.episodes.at(-1)?.number ?? 0;
        for (const file of season.files.filter((candidate) => !result.has(candidate))) {
            const slot = isSameOrder ? slots?.[file.number - 1] : undefined;
            const isTaken = namedFiles.some(
                ([other, named]) =>
                    (other.season !== file.season || other.number !== file.number) &&
                    named.some((episode) => episode.season === file.season && episode.number === file.number),
            );
            if (slot) {
                result.set(file, slot);
            } else if (slots && isSameOrder) {
                places.set(file, [{ season: file.season, episode: lastNumber + file.number - slots.length }]);
            } else if (slots || isTaken) {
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

/** Names are more reliable than numbers, because the metadata source can have another order. */
function findByName({ path, season }: NumberedFile, episodes: KnownEpisode[], isCombined: boolean): { found: KnownEpisode[]; isWholeText: boolean } {
    const stem = path
        .slice(path.lastIndexOf("/") + 1)
        .replace(/\.[^.]+$/, "")
        .replace(/[._]/g, " ");
    const number = NUMBER_IN_NAME.exec(stem);
    if (!number) {
        return { found: [], isWholeText: false };
    }
    const [afterNumber] = stem.slice(number.index + number[0].length).split(RELEASE_INFO);
    const text = normalizeText(afterNumber);
    const parts = new Set(afterNumber.split(NAME_SEPARATOR).map(normalizeText));

    const names = episodes
        // Names like "Pilot" can occur in each season
        .filter((episode) => episode.season === season || isCombined)
        .flatMap((episode) => [...new Set(episode.names.map(normalizeText))].map((name) => ({ name, episode })))
        .filter(({ name }) => name.length >= MIN_NAME_LENGTH)
        .sort((a, b) => b.name.length - a.name.length || Number(b.episode.season === season) - Number(a.episode.season === season));
    let rest = ` ${text} `;
    let hasWholePart = false;
    const found = new Set<KnownEpisode>();
    for (const { name, episode } of names) {
        const isAmbiguous = names.some(
            (other) => other.name === name && other.episode !== episode && (other.episode.season === season || episode.season !== season),
        );
        if (!isAmbiguous && !found.has(episode) && rest.includes(` ${name} `)) {
            found.add(episode);
            rest = rest.replace(` ${name} `, "  ");
            hasWholePart ||= parts.has(name);
        }
    }
    const restLength = rest.replace(/ (?:and|und) /g, " ").replaceAll(" ", "").length;
    const isMostlyNames = restLength <= text.replaceAll(" ", "").length * (1 - MIN_NAME_SHARE);
    const isCertain = isMostlyNames || (isCombined && hasWholePart);
    return { found: isCertain ? episodes.filter((episode) => found.has(episode)) : [], isWholeText: restLength === 0 };
}

/** If only one name of a pair is known, for example because of another translation, the other episode is from the same day. */
function completePairs(result: Map<NumberedFile, KnownEpisode[]>, partlyNamed: ReadonlySet<NumberedFile>, episodes: KnownEpisode[]): void {
    const used = new Set([...result.values()].flat());
    for (const [file, allFound] of result) {
        const inOwnSeason = allFound.filter(({ season }) => season === file.season);
        // `Name 3` also contains the episode `Name` of another season
        const found = partlyNamed.has(file) && inOwnSeason.length > 0 ? inOwnSeason : allFound;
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

/** File names often contain `ae` instead of `ä`. */
function normalizeText(text: string): string {
    return normalizeName(text).replace(/([aou])e/g, "$1");
}

function getMedian(values: number[]): number | undefined {
    return values.toSorted((a, b) => a - b).at(Math.floor(values.length / 2));
}
