import { normalizeName } from "./pick-best-match";

interface NamedEpisode {
    season: number;
    number: number;
    /** In all languages */
    names: string[];
}

interface SearchedFile {
    path: string;
    season: number;
    number: number;
}

const NUMBER_IN_NAME = /\bs\d{1,4}[ ._-]*e\d{1,4}(?:v\d)?(?:[ ._-]*(?:e|-)\d{1,4})*\b|\b\d{1,2}x\d{2,3}\b/i;
const RELEASE_INFO =
    /[[({]|\b(?:\d{3,4}[pi]|4k|uhd|blu-?ray|b[dr]-?rip|web(?:-?dl|-?rip)?|hdtv|dvd(?:-?rip)?|remux|[xh][ .]?26[45]|hevc|avc|av1|german|english|multi|dual|dl)\b/i;
const NAME_SEPARATOR = /\s-+\s|[/&+,;]|\s(?:and|und)\s/i;
const IGNORED_WORDS = new Set(["and", "und", "the", "a", "an", "der", "die", "das", "ein", "eine"]);
const ROMAN_NUMERALS = ["ii", "iii", "iv", "v", "vi", "vii", "viii", "ix"];

const MIN_NAME_LENGTH = 3;
const MIN_NAME_SHARE = 0.6;
/** Shorter names are too similar to each other. */
const MIN_SIMILAR_NAME_LENGTH = 6;
const MIN_SIMILARITY = 0.8;

interface Candidate<Episode> {
    episode: Episode;
    name: string;
}

interface Match<Episode> extends Candidate<Episode> {
    words: number[];
    similarity: number;
}

/**
 * Names are more reliable than numbers, because the metadata source can have another order. They can be spelled differently.
 * Other seasons are only searched for a file with several episodes.
 */
export function findEpisodesByName<Episode extends NamedEpisode>(
    { path, season, number }: SearchedFile,
    episodes: Episode[],
    hasSeveralEpisodes: boolean,
): Episode[] {
    const stem = path
        .slice(path.lastIndexOf("/") + 1)
        .replace(/\.[^.]+$/, "")
        .replace(/[._]/g, " ");
    const numberInName = NUMBER_IN_NAME.exec(stem);
    if (!numberInName) {
        return [];
    }
    const [text] = stem.slice(numberInName.index + numberInName[0].length).split(RELEASE_INFO);
    const words = getWords(text);
    const parts = new Set(text.split(NAME_SEPARATOR).map(toCompactName));

    const getPriority = (episode: Episode) => (episode.season === season ? (episode.number === number ? 2 : 1) : 0);
    const candidates = episodes
        // Names like "Pilot" can occur in each season
        .filter((episode) => episode.season === season || hasSeveralEpisodes)
        .flatMap((episode) => getCompactNames(episode).map((name) => ({ name, episode })))
        .filter(({ name }) => name.length >= MIN_NAME_LENGTH)
        .sort((a, b) => b.name.length - a.name.length || getPriority(b.episode) - getPriority(a.episode));

    const usedWords = new Set<number>();
    const matches = new Map<Episode, Match<Episode>>();
    const add = (match: Match<Episode>) => {
        matches.set(match.episode, match);
        match.words.forEach((index) => usedWords.add(index));
    };
    const texts = new Set(getWindows(words, Infinity, usedWords).map((window) => window.text));
    const exact = candidates.filter(({ name }) => texts.has(name));
    for (const candidate of exact) {
        const isAmbiguous = exact.some(
            ({ name, episode }) =>
                name === candidate.name && episode !== candidate.episode && (episode.season === season || candidate.episode.season !== season),
        );
        const found = isAmbiguous || matches.has(candidate.episode) ? undefined : findWords(words, candidate.name, usedWords);
        if (found) {
            add({ ...candidate, words: found, similarity: 1 });
        }
    }
    for (let match = findMostSimilar(words, candidates, usedWords, getPriority); match;) {
        add(match);
        const remaining = candidates.filter(({ episode }) => !matches.has(episode));
        match = findMostSimilar(words, remaining, usedWords, getPriority);
    }

    const restLength = words.filter((_, index) => !usedWords.has(index)).join("").length;
    const isMostlyNames = restLength <= words.join("").length * (1 - MIN_NAME_SHARE);
    const isPart = ({ name }: Match<Episode>) => parts.has(name);
    if (!isMostlyNames && !(hasSeveralEpisodes && [...matches.values()].some(isPart))) {
        return [];
    }
    return episodes.filter((episode) => {
        const match = matches.get(episode);
        // Common words of a longer name can also be the name of an episode in another season
        return match && (episode.season === season || restLength === 0 || isPart(match) || match.words.length > 2);
    });
}

/** Returns the positions of consecutive words that result in the name. Spaces don't matter, for example in `Mermaidman` or `F.U.N.`. */
function findWords(words: string[], name: string, usedWords: ReadonlySet<number>): number[] | undefined {
    return getWindows(words, name.length, usedWords).find(({ text, positions }) => text === name && !isNumbered(words, positions))?.positions;
}

/** `Name 3` is another episode than `Name`. */
function isNumbered(words: string[], positions: number[]): boolean {
    const next = (positions.at(-1) ?? 0) + 1;
    return /^\d{1,2}$/.test(words[next] ?? "") || (/^(?:part|teil)$/.test(words[next] ?? "") && /^\d{1,2}$/.test(words[next + 1] ?? ""));
}

function findMostSimilar<Episode extends NamedEpisode>(
    words: string[],
    candidates: Candidate<Episode>[],
    usedWords: ReadonlySet<number>,
    getPriority: (episode: Episode) => number,
): Match<Episode> | undefined {
    const maxLength = Math.max(0, ...candidates.map(({ name }) => name.length / MIN_SIMILARITY));
    const windows = getWindows(words, maxLength, usedWords).filter(
        // The end of the name can be missing in the text, so the number does not have to follow directly
        ({ text, positions }) =>
            text.length >= MIN_SIMILAR_NAME_LENGTH &&
            !isNumbered(words, positions) &&
            !isNumbered(words, [...positions, (positions.at(-1) ?? 0) + 1]),
    );
    if (windows.length === 0) {
        return undefined;
    }
    let best: Match<Episode> | undefined;
    for (const { text, positions } of windows) {
        for (const candidate of candidates) {
            const similarity = getSimilarity(text, candidate.name);
            const isBetter =
                !best ||
                similarity > best.similarity ||
                (similarity === best.similarity && getPriority(candidate.episode) > getPriority(best.episode));
            if (similarity >= MIN_SIMILARITY && isBetter) {
                best = { ...candidate, words: positions, similarity };
            }
        }
    }
    return best;
}

function getWindows(words: string[], maxLength: number, usedWords: ReadonlySet<number>): { text: string; positions: number[] }[] {
    return [...words.keys()].flatMap((start) => {
        const windows = [];
        let text = "";
        const positions: number[] = [];
        for (let end = start; end < words.length && !usedWords.has(end) && text.length < maxLength; end++) {
            text += words[end];
            positions.push(end);
            windows.push({ text, positions: [...positions] });
        }
        return windows;
    });
}

/** Share of the characters that don't have to be changed. Names with different numbers are never similar. */
function getSimilarity(a: string, b: string): number {
    const length = Math.max(a.length, b.length);
    // Most names differ that much, so this has to be fast
    if (b.length < MIN_SIMILAR_NAME_LENGTH || Math.min(a.length, b.length) < length * MIN_SIMILARITY) {
        return 0;
    }
    const maxDistance = Math.floor(length * (1 - MIN_SIMILARITY) + Number.EPSILON * length);
    if (a.replace(/\D/g, "") !== b.replace(/\D/g, "")) {
        return 0;
    }

    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i++) {
        const current = [i];
        for (let j = 1; j <= b.length; j++) {
            current.push(Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
        }
        if (current.every((distance) => distance > maxDistance)) {
            return 0;
        }
        previous = current;
    }
    return 1 - previous[b.length] / length;
}

const compactNames = new WeakMap<NamedEpisode, string[]>();

/** Cached, because each file is compared with all episodes. */
function getCompactNames(episode: NamedEpisode): string[] {
    const names = compactNames.get(episode) ?? [...new Set(episode.names.map(toCompactName))];
    compactNames.set(episode, names);
    return names;
}

function toCompactName(name: string): string {
    return getWords(name).join("");
}

function getWords(text: string): string[] {
    const words = normalizeName(text)
        .split(" ")
        // File names often contain `ae` instead of `ä`
        .map((word) => (ROMAN_NUMERALS.includes(word) ? String(ROMAN_NUMERALS.indexOf(word) + 2) : word.replace(/([aou])e/g, "$1")))
        .filter(Boolean);
    const relevant = words.filter((word) => !IGNORED_WORDS.has(word));
    return relevant.length > 0 ? relevant : words;
}
