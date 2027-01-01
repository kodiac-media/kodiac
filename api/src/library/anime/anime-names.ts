import type { AnimeName } from "../entities/anime-name.entity";
import { TitleType } from "../entities/library.enums";
import { normalizeName } from "../metadata/pick-best-match";

export type AnimeNameData = Pick<AnimeName, "key" | "type" | "isOfficial" | "anidbId" | "metadataId" | "season" | "episodeOffset">;

type AnimePlace = Pick<AnimeName, "type" | "metadataId" | "season" | "episodeOffset">;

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

/** Returns the place of the anime in an entry of the metadata source, or nothing if the anime is not part of it or if the name stands for several seasons. */
export function findAnimePlace<Name extends AnimePlace & Pick<AnimeName, "isOfficial">>(
    names: Name[],
    metadataId: string | null | undefined,
): Name | undefined {
    const [first, ...others] = pickCertainNames(names.filter((name) => name.metadataId === metadataId));
    return others.every(({ season, episodeOffset }) => season === first.season && episodeOffset === first.episodeOffset) ? first : undefined;
}

/**
 * Converts the numbers of an anime that is a later season in the metadata source, for example `Kimetsu no Yaiba: Yuukaku Hen - 05`.
 * Files with another season than the first one already have the numbers of the whole series.
 */
export function placeAnimeEpisodes<Detected extends DetectedEpisodes>(detected: Detected, place: AnimePlace | undefined): Detected {
    if (place?.season == null || (detected.season ?? 1) !== 1) {
        return detected;
    }
    // Numbers without a season can continue across all seasons
    if (place.season === 1 && place.episodeOffset === 0) {
        return detected;
    }
    return { ...detected, season: place.season, episodes: detected.episodes.map((episode) => episode + place.episodeOffset) };
}
