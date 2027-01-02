import type { AnimeName } from "../entities/anime-name.entity";
import { TitleType } from "../entities/library.enums";
import { normalizeName } from "../metadata/pick-best-match";

export type AnimeNameData = Pick<AnimeName, "key" | "type" | "isOfficial" | "anidbId" | "metadataId" | "season" | "episodeOffset">;

type AnimePlace = Pick<AnimeName, "type" | "metadataId" | "season" | "episodeOffset">;

interface SeasonPlace {
    season: number;
    episodeOffset: number;
}

interface DetectedEpisodes {
    season?: number | null;
    episodes: number[];
}

// The others are synonyms, short names and names on trading cards
const OFFICIAL_TYPES = ["main", "official"];

// Japanese, Chinese or Korean name with a translation after it, such as `進撃の巨人 Attack on Titan`
const ORIGINAL_NAME = /^([^a-z]*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}][^a-z]*?)[\s(]+[a-z][a-z\s\d:!?'.)-]*$/iu;

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Ignores spaces, years and the article at the start, for example in `Dragonball`, `Hunter x Hunter (2011)` and `The Promised Neverland`. */
export function getAnimeKey(name: string): string {
    const withoutYear = name.replace(/\s*\((?:19|20)\d{2}\)\s*$/, "");
    return normalizeName(withoutYear)
        .replace(/^(?:the|an?) (?=.)/, "")
        .replaceAll(" ", "");
}

/**
 * `names` is the XML file with all names of AniDB. `mappings` is the one of the project Anime-Lists, which assigns the entries of
 * AniDB to TMDB. Anime without an entry in TMDB are left out.
 */
export function readAnimeNames(names: string, mappings: string): AnimeNameData[] {
    const places = readPlaces(mappings);
    const result = new Map<string, AnimeNameData>();
    let anidbId = "";
    for (const [, startedId, attributes, name] of names.matchAll(/<anime aid="(\d+)">|<title\s([^>]*)>([^<]*)<\/title>/g)) {
        if (startedId) {
            anidbId = startedId;
            continue;
        }
        const fullName = decodeEntities(name);
        const isOfficial = OFFICIAL_TYPES.includes(/\btype="(\w+)"/.exec(attributes)?.[1] ?? "");
        const spellings = [
            { key: getAnimeKey(fullName), isOfficial },
            { key: getAnimeKey(ORIGINAL_NAME.exec(fullName)?.[1] ?? ""), isOfficial: false },
        ];
        for (const { key, isOfficial } of spellings.filter(({ key }) => key)) {
            for (const place of places.get(anidbId) ?? []) {
                const id = [key, anidbId, place.type, place.metadataId].join("|");
                result.set(id, { key, anidbId: Number(anidbId), ...place, isOfficial: isOfficial || Boolean(result.get(id)?.isOfficial) });
            }
        }
    }
    return [...result.values()];
}

function readPlaces(mappings: string): Map<string, AnimePlace[]> {
    const places = new Map<string, AnimePlace[]>();
    for (const [tag] of mappings.matchAll(/<anime\s[^>]*>/g)) {
        // All of these attributes are numbers, so nothing is escaped
        const attributes = new Map([...tag.matchAll(/(\w+)="([^"]*)"/g)].map(([, name, value]) => [name, value.trim()]));
        const season = attributes.get("tmdbseason") ?? "";
        const series = getIds(attributes.get("tmdbtv")).map((metadataId) => ({
            type: TitleType.series,
            metadataId,
            // `a` stands for several seasons
            season: /^\d+$/.test(season) ? Number(season) : null,
            episodeOffset: Number(attributes.get("tmdboffset")) || 0,
        }));
        const movies = getIds(attributes.get("tmdbid")).map((metadataId) => ({
            type: TitleType.movie,
            metadataId,
            season: null,
            episodeOffset: 0,
        }));
        places.set(attributes.get("anidbid") ?? "", [...series, ...movies]);
    }
    return places;
}

function decodeEntities(text: string): string {
    return text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (entity, decimal?: string, hex?: string, name?: string) => {
        if (name) {
            return entities[name] ?? entity;
        }
        return String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex ?? "", 16));
    });
}

function getIds(value = ""): string[] {
    return value.split(",").filter((id) => /^\d+$/.test(id));
}

/** Official names take precedence, because short names often stand for several anime. */
export function pickCertainNames<Name extends Pick<AnimeName, "isOfficial">>(names: Name[]): Name[] {
    const official = names.filter(({ isOfficial }) => isOfficial);
    return official.length > 0 ? official : names;
}

/**
 * Returns the place of the anime in an entry of the metadata source, or nothing if the anime is not part of it or if the name stands
 * for several seasons. AniDB also splits seasons and often gives the parts the same name, then it is the first one.
 */
export function findAnimePlace<Name extends AnimePlace & Pick<AnimeName, "isOfficial">>(
    names: Name[],
    metadataId: string | null | undefined,
): Name | undefined {
    const [first, ...others] = pickCertainNames(names.filter((name) => name.metadataId === metadataId));
    return others.every(({ season }) => season === first.season)
        ? others.reduce((earliest, name) => (name.episodeOffset < earliest.episodeOffset ? name : earliest), first)
        : undefined;
}

/** Returns a name that only stands for the beginning of this season. `parts` are all anime of the entry `metadataId`. */
export function findSeasonKey<Name extends AnimePlace & Pick<AnimeName, "isOfficial" | "key">>(
    parts: Name[],
    metadataId: string,
    season: number,
): string | undefined {
    const places = [...Map.groupBy(parts, ({ key }) => key).values()].flatMap((names) => findAnimePlace(names, metadataId) ?? []);
    const [first] = places
        .filter((place) => place.season === season)
        .sort((a, b) => a.episodeOffset - b.episodeOffset || Number(b.isOfficial) - Number(a.isOfficial) || (a.key < b.key ? -1 : 1));
    return first?.key;
}

/**
 * Converts the numbers of an anime that is a later season in the metadata source, for example `Kimetsu no Yaiba: Yuukaku Hen - 05`.
 * Files with only other seasons than the first one already have the numbers of the whole series. Otherwise, their season 2 is the
 * anime after `place`. `parts` are all anime of the entry.
 */
export function placeAnimeEpisodes<Detected extends DetectedEpisodes>(
    files: Detected[],
    place: AnimePlace | undefined,
    parts: AnimePlace[],
): Detected[] {
    // Numbers without a season can continue across all seasons
    if (place?.season == null || (place.season === 1 && place.episodeOffset === 0)) {
        return files;
    }
    const first = { season: place.season, episodeOffset: place.episodeOffset };
    const firstNumbers = new Map<number, number>();
    for (const { season, episodes } of files) {
        firstNumbers.set(season ?? 1, Math.min(firstNumbers.get(season ?? 1) ?? Infinity, ...episodes));
    }
    const getPart = (season: number): SeasonPlace | undefined => {
        if (season === 1) {
            return first;
        }
        if (season === 0 || !firstNumbers.has(1)) {
            return undefined;
        }
        const part = findLaterPart(first, parts, season - 1);
        // For example `S01E13` and then `S02E14`
        const isContinued = part.season === first.season && (firstNumbers.get(season) ?? 0) > part.episodeOffset - first.episodeOffset;
        return isContinued ? first : part;
    };
    return files.map((file) => {
        const part = getPart(file.season ?? 1);
        return part ? { ...file, season: part.season, episodes: file.episodes.map((episode) => episode + part.episodeOffset) } : file;
    });
}

function findLaterPart(place: SeasonPlace, parts: AnimePlace[], distance: number): SeasonPlace {
    const later = new Map<string, SeasonPlace>();
    for (const { season, episodeOffset } of parts) {
        if (season != null && (season > place.season || (season === place.season && episodeOffset > place.episodeOffset))) {
            later.set(`${season}|${episodeOffset}`, { season, episodeOffset });
        }
    }
    const sorted = [...later.values()].sort((a, b) => a.season - b.season || a.episodeOffset - b.episodeOffset);
    // An unknown season is better than the episodes of another one
    return sorted[distance - 1] ?? { season: (sorted.at(-1) ?? place).season + distance - sorted.length, episodeOffset: 0 };
}
