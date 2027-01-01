import { normalizeName } from "./metadata/pick-best-match";

const MIN_NAME_LENGTH = 4;

export interface NamedEpisode {
    season: number;
    number: number;
    names: string[];
}

/** Finds the episode whose name is in the file name. Prefers the longest name, because short ones can be part of others. */
export function suggestEpisode(path: string, episodes: NamedEpisode[]): NamedEpisode | undefined {
    const fileName = ` ${normalizeName(path.slice(path.lastIndexOf("/") + 1))} `;
    const getLength = ({ names }: NamedEpisode) =>
        Math.max(
            0,
            ...names
                .map((name) => normalizeName(name))
                .filter((name) => name.length >= MIN_NAME_LENGTH && fileName.includes(` ${name} `))
                .map((name) => name.length),
        );
    const [best] = episodes
        .map((episode) => ({ episode, length: getLength(episode) }))
        .filter(({ length }) => length > 0)
        .sort((a, b) => b.length - a.length);
    return best?.episode;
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
