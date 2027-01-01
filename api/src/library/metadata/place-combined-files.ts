import { normalizeName } from "./pick-best-match";

export interface NumberedFile {
    path: string;
    /** Number of the episode in the file name */
    number: number;
    durationMs?: number | null;
}

export interface KnownEpisode {
    number: number;
    airDate?: string | null;
    runtimeMinutes?: number | null;
    /** In all languages */
    names: string[];
}

const NUMBER_IN_NAME = /\bs\d{1,4}[ ._-]*e\d{1,4}(?:v\d)?\b|\b\d{1,2}x\d{2,3}\b/i;
const RELEASE_INFO =
    /[[({]|\b(?:\d{3,4}[pi]|4k|uhd|blu-?ray|b[dr]-?rip|web(?:-?dl|-?rip)?|hdtv|dvd(?:-?rip)?|remux|[xh][ .]?26[45]|hevc|avc|av1|german|english|multi|dual|dl)\b/i;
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
 * episodes that are broadcast in pairs, and the metadata source numbers each of them. The files belong to the same season.
 * Files that are not in the result keep their number. `assignedFiles` is the number of files that were assigned manually.
 */
export function placeCombinedFiles<File extends NumberedFile>(files: File[], episodes: KnownEpisode[], assignedFiles = 0): Map<File, number[]> {
    const sorted = episodes.toSorted((a, b) => a.number - b.number);
    const result = new Map<File, number[]>();
    for (const file of files) {
        const numbers = findByName(file.path, sorted);
        if (numbers.length > 0) {
            result.set(file, numbers);
        }
    }

    const slots = findSlots(files, sorted, assignedFiles);
    for (const file of slots ? files.filter((file) => !result.has(file)) : []) {
        const slot = slots?.[file.number - 1];
        // Files after the last known episode must not take the number of another one
        result.set(file, slot?.map(({ number }) => number) ?? [(sorted.at(-1)?.number ?? 0) + file.number - (slots?.length ?? 0)]);
    }
    return result;
}

/** Names are more reliable than numbers, because the metadata source can have another order. */
function findByName(path: string, episodes: KnownEpisode[]): number[] {
    const stem = path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
    const number = NUMBER_IN_NAME.exec(stem);
    if (!number) {
        return [];
    }
    const afterNumber = stem.slice(number.index + number[0].length);
    const text = normalizeName(afterNumber.split(RELEASE_INFO)[0]);

    const names = episodes
        .flatMap((episode) => [...new Set(episode.names.map(normalizeName))].map((name) => ({ name, number: episode.number })))
        .filter(({ name }) => name.length >= MIN_NAME_LENGTH)
        .sort((a, b) => b.name.length - a.name.length);
    let rest = ` ${text} `;
    const found = new Set<number>();
    for (const { name, number } of names) {
        if (!found.has(number) && rest.includes(` ${name} `)) {
            if (names.some((other) => other.name === name && other.number !== number)) {
                return [];
            }
            found.add(number);
            rest = rest.replace(` ${name} `, "  ");
        }
    }
    const restLength = rest.replace(/ (?:and|und) /g, " ").replaceAll(" ", "").length;
    const isMostlyNames = restLength <= text.replaceAll(" ", "").length * (1 - MIN_NAME_SHARE);
    return isMostlyNames ? [...found].sort((a, b) => a - b) : [];
}

/** Returns the episodes of each file number, or nothing if the files contain single episodes. */
function findSlots(files: NumberedFile[], episodes: KnownEpisode[], assignedFiles: number): KnownEpisode[][] | undefined {
    const typicalRuntime = getMedian(episodes.flatMap(({ runtimeMinutes }) => runtimeMinutes || []));
    const typicalLength = getMedian(files.flatMap(({ durationMs }) => (durationMs ? durationMs / MINUTE_MS : [])));
    if (!typicalRuntime || !typicalLength || typicalLength < typicalRuntime * MIN_COMBINED_RATIO) {
        return undefined;
    }

    const getLength = (slot: KnownEpisode[]) => slot.reduce((sum, { runtimeMinutes }) => sum + (runtimeMinutes || typicalRuntime), 0);
    const group = (canJoin: (previous: KnownEpisode, next: KnownEpisode) => boolean) =>
        episodes.reduce<KnownEpisode[][]>((slots, episode) => {
            const slot = slots.at(-1);
            const getDifference = (candidate: KnownEpisode[]) => Math.abs(getLength(candidate) - typicalLength);
            if (slot && canJoin(slot[slot.length - 1], episode) && getDifference([...slot, episode]) < getDifference(slot)) {
                slot.push(episode);
            } else {
                slots.push([episode]);
            }
            return slots;
        }, []);
    const isFitting = (slots: KnownEpisode[][]) => {
        const fitting = files.filter(({ number, durationMs }) => {
            const slot = slots[number - 1];
            const length = (durationMs ?? 0) / MINUTE_MS;
            return slot && Math.abs(getLength(slot) - length) <= length * MAX_LENGTH_DIFFERENCE;
        });
        return fitting.length >= files.length * MIN_FITTING_SHARE;
    };

    const byDate = group((previous, next) => Boolean(next.airDate) && previous.airDate === next.airDate);
    if (isFitting(byDate)) {
        return byDate;
    }
    // The parts were broadcast on different days. Without the dates, a missing file could shift all others, so the count has to match.
    const byLength = group(() => true);
    const missingFiles = byLength.length - Math.max(...files.map(({ number }) => number));
    return missingFiles >= 0 && missingFiles <= assignedFiles && isFitting(byLength) ? byLength : undefined;
}

function getMedian(values: number[]): number | undefined {
    return values.toSorted((a, b) => a - b).at(Math.floor(values.length / 2));
}
