import type { TitleGridBlockData, TitleSelectionBlockData } from "@src/blocks.generated";
import type { GQLQuerytitlesArgs, GQLTitleSort } from "@src/graphql.generated";

const sortBySource: Record<Exclude<TitleSelectionBlockData["source"], "manual" | "random">, GQLTitleSort> = {
    newest: { field: "createdAt", direction: "DESC" },
    bestRated: { field: "rating", direction: "DESC" },
};

type TitleSelectionVariables = Pick<GQLQuerytitlesArgs, "filter" | "genres" | "isAnime" | "sort"> & { limit: number };

/** Limits the titles to the type, library and genre that were chosen in the admin. */
export function getTitleFilterVariables({
    kind,
    libraryId,
    genre,
}: Pick<TitleGridBlockData, "kind" | "libraryId" | "genre">): Pick<TitleSelectionVariables, "filter" | "genres" | "isAnime"> {
    return {
        filter: {
            ...(libraryId && { library: { equal: libraryId } }),
            ...(kind && kind !== "anime" && { type: { equal: kind === "movies" ? "movie" : "series" } }),
        },
        isAnime: kind && kind === "anime",
        genres: genre ? [genre] : undefined,
    };
}

/** Returns `null` if no title is selected. */
export function getTitleSelectionVariables({
    source,
    titleIds,
    kind,
    libraryId,
    genre,
    count,
    randomChange,
}: TitleSelectionBlockData): TitleSelectionVariables | null {
    if (source === "manual") {
        return titleIds.length > 0 ? { filter: { id: { isAnyOf: titleIds } }, limit: titleIds.length } : null;
    }
    return {
        ...getTitleFilterVariables({ kind, libraryId, genre }),
        limit: count,
        sort: [source === "random" ? { field: randomChange === "everyVisit" ? "random" : "randomOfDay", direction: "ASC" } : sortBySource[source]],
    };
}

/** Puts chosen titles in the order of the selection. Automatic selections are already sorted. */
export function sortBySelection<Title extends { id: string }>(titles: Title[], { source, titleIds }: TitleSelectionBlockData): Title[] {
    return source === "manual" ? titles.toSorted((a, b) => titleIds.indexOf(a.id) - titleIds.indexOf(b.id)) : titles;
}
