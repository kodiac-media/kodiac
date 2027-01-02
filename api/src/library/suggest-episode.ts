import { normalizeName } from "./metadata/pick-best-match";

const MIN_NAME_LENGTH = 4;

export interface NamedEpisode {
    season: number;
    number: number;
    names: string[];
}

/** Finds the episode whose name is in the file name. Prefers the longest name, because short ones can be part of others. */
export function suggestEpisode<Episode extends NamedEpisode>(path: string, episodes: Episode[]): Episode | undefined {
    const fileName = ` ${normalizeForSearch(path.slice(path.lastIndexOf("/") + 1))} `;
    const getLength = ({ names }: NamedEpisode) =>
        Math.max(
            0,
            ...names
                .map(normalizeForSearch)
                .filter((name) => name.length >= MIN_NAME_LENGTH && fileName.includes(` ${name} `))
                .map((name) => name.length),
        );
    const [best] = episodes
        .map((episode) => ({ episode, length: getLength(episode) }))
        .filter(({ length }) => length > 0)
        .sort((a, b) => b.length - a.length);
    return best?.episode;
}

/** `normalizeName` turns `&` into the English word, also in German names. */
function normalizeForSearch(name: string): string {
    return normalizeName(name).replace(/\bund\b/g, "and");
}

/** Reads the season from names such as `Series S00 - Name.mkv` and `Season 00`. */
export function suggestSeason(path: string): number | null {
    for (const name of path.split("/").reverse()) {
        const match = /\b(?:s|season[ .-]*|staffel[ .-]*)(\d{1,4})\b/i.exec(name);
        if (match) {
            return Number(match[1]);
        }
        if (/^specials?$/i.test(name)) {
            return 0;
        }
    }
    return null;
}
