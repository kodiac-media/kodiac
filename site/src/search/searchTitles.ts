import { gql } from "@dextinity/site-nextjs";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { createGraphQLFetch } from "@src/util/graphQLClient";

import { searchResultFragment } from "./SearchResult.fragment";
import type { GQLSearchResultFragment } from "./SearchResult.fragment.generated";
import type { GQLSearchTitlesQuery, GQLSearchTitlesQueryVariables } from "./searchTitles.generated";

export interface SearchResults {
    titles: GQLSearchResultFragment[];
    totalCount: number;
}

const MAX_RESULTS = 12;
const CACHE_DURATION_MS = 60_000;

const graphQLFetch = createGraphQLFetch();
const cache = new Map<string, { results: Promise<SearchResults>; loadedAt: number }>();

/** Returns the newest titles if there is nothing to search for. Repeated searches, such as after deleting a letter, don't send a request. */
export function searchTitles(search: string, locale: string): Promise<SearchResults> {
    const key = `${locale}/${search.toLowerCase()}`;
    const cached = cache.get(key);
    if (cached && Date.now() - cached.loadedAt < CACHE_DURATION_MS) {
        return cached.results;
    }
    const results = fetchTitles(search, locale);
    cache.set(key, { results, loadedAt: Date.now() });
    results.catch(() => cache.delete(key));
    return results;
}

async function fetchTitles(search: string, locale: string): Promise<SearchResults> {
    const { titles } = await graphQLFetch<GQLSearchTitlesQuery, GQLSearchTitlesQueryVariables>(
        gql`
            query SearchTitles($search: String, $sort: [TitleSort!]!, $language: Language!, $limit: Int!) {
                titles(search: $search, sort: $sort, language: $language, limit: $limit, withoutDuplicates: true) {
                    nodes {
                        ...SearchResult
                    }
                    totalCount
                }
            }
            ${searchResultFragment}
        `,
        {
            search: search || undefined,
            sort: search
                ? [
                      { field: "relevance", direction: "ASC" },
                      { field: "rating", direction: "DESC" },
                  ]
                : [{ field: "createdAt", direction: "DESC" }],
            language: getContentLanguage(locale),
            limit: MAX_RESULTS,
        },
    );
    return { titles: titles.nodes, totalCount: titles.totalCount };
}
