import { SortDirection } from "@dextinity/cms-api";
import { type TitleSort, TitleSortField } from "@src/library/dto/title.sort";
import type { Genre } from "@src/library/entities/library.enums";
import type { Request } from "express";

import { findGenres } from "./genres";
import { fromJellyfinId } from "./ids";
import { getQueryBoolean, getQueryList, getQueryNumber, getQueryValue } from "./query";

export const itemKinds = ["Movie", "Series", "Season", "Episode"] as const;
export type ItemKind = (typeof itemKinds)[number];

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

export interface ItemsQuery {
    /** `undefined` if the client wants the usual ones of the parent */
    kinds?: ItemKind[];
    excludedKinds: ItemKind[];
    /** `null` if it is no ID */
    parentId?: string | null;
    ids?: string[];
    search?: string;
    isRecursive: boolean;
    genres?: Genre[];
    years?: number[];
    nameStart?: string;
    isWatched?: boolean;
    isStarted: boolean;
    isFavorite?: boolean;
    sort: TitleSort[];
    offset: number;
    limit: number;
}

const sortFields: Record<string, TitleSortField> = {
    SortName: TitleSortField.sortName,
    Name: TitleSortField.sortName,
    SeriesSortName: TitleSortField.sortName,
    ProductionYear: TitleSortField.year,
    PremiereDate: TitleSortField.year,
    DateCreated: TitleSortField.createdAt,
    DateLastContentAdded: TitleSortField.createdAt,
    CommunityRating: TitleSortField.rating,
    CriticRating: TitleSortField.rating,
    Random: TitleSortField.random,
};

export function parseItemsQuery(query: Request["query"]): ItemsQuery {
    const kinds = getQueryList(query, "includeItemTypes");
    const ids = getQueryList(query, "ids");
    const genres = [...getQueryList(query, "genres", "|"), ...getQueryList(query, "genreIds", /[|,]/)];
    const years = getQueryList(query, "years").map(Number).filter(Number.isInteger);
    const filters = getQueryList(query, "filters");
    const parentId = getQueryValue(query, "parentId");
    const isFavorite = getQueryBoolean(query, "isFavorite");
    return {
        kinds: kinds.length > 0 ? toKinds(kinds) : undefined,
        excludedKinds: toKinds(getQueryList(query, "excludeItemTypes")),
        parentId: parentId && fromJellyfinId(parentId),
        ids: ids.length > 0 ? ids.map(fromJellyfinId).filter((id) => id !== null) : undefined,
        search: getQueryValue(query, "searchTerm")?.trim() || undefined,
        isRecursive: getQueryBoolean(query, "recursive") ?? false,
        genres: genres.length > 0 ? findGenres(genres) : undefined,
        years: years.length > 0 ? years : undefined,
        nameStart: getQueryValue(query, "nameStartsWith"),
        isWatched: filters.includes("IsPlayed") ? true : filters.includes("IsUnplayed") ? false : getQueryBoolean(query, "isPlayed"),
        isStarted: filters.includes("IsResumable"),
        isFavorite: filters.includes("IsFavorite") ? true : isFavorite,
        sort: parseSort(getQueryList(query, "sortBy"), getQueryList(query, "sortOrder")),
        offset: getQueryNumber(query, "startIndex") ?? 0,
        limit: Math.min(getQueryNumber(query, "limit") ?? DEFAULT_LIMIT, MAX_LIMIT),
    };
}

/** Leaves out what Kodiac does not have, such as music. */
function toKinds(values: string[]): ItemKind[] {
    return itemKinds.filter((kind) => values.includes(kind));
}

function parseSort(fields: string[], directions: string[]): TitleSort[] {
    const sort = fields.flatMap((name, index) => {
        const field = sortFields[name];
        const direction = (directions[index] ?? directions.at(-1)) === "Descending" ? SortDirection.DESC : SortDirection.ASC;
        return field ? [{ field, direction }] : [];
    });
    return sort.length > 0 ? sort : [{ field: TitleSortField.sortName, direction: SortDirection.ASC }];
}
