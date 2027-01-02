import { type BlockLoaderOptions, gql } from "@dextinity/site-nextjs";
import type { TitleGridBlockData } from "@src/blocks.generated";
import type { GQLTitleSort } from "@src/graphql.generated";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { libraryFetchOptions } from "@src/library/libraryFetchOptions";
import type { TitleListVariables } from "@src/library/LibraryTitles";
import { titleCardFragment } from "@src/library/TitleCard.fragment";

import type { GQLTitleGridTitlesQuery, GQLTitleGridTitlesQueryVariables } from "./TitleGridBlock.loader.generated";
import { getTitleFilterVariables } from "./titleSelection";

const FIRST_PAGE_SIZE = 60;

const byName: GQLTitleSort = { field: "sortName", direction: "ASC" };
const sortBySorting: Record<TitleGridBlockData["sorting"], GQLTitleSort[]> = {
    name: [byName],
    newest: [{ field: "createdAt", direction: "DESC" }],
    bestRated: [{ field: "rating", direction: "DESC" }, byName],
    year: [{ field: "year", direction: "DESC" }, byName],
};

export interface LoadedTitleGrid {
    titles: GQLTitleGridTitlesQuery["titles"]["nodes"];
    totalCount: number;
    /** To load more titles */
    variables: TitleListVariables;
}

/** Loads the first titles. The browser loads the others while scrolling. */
export async function loadTitleGrid({ blockData, graphQLFetch }: BlockLoaderOptions<TitleGridBlockData>, language: string): Promise<LoadedTitleGrid> {
    const variables: TitleListVariables = {
        ...getTitleFilterVariables(blockData),
        isPlayable: true,
        withoutDuplicates: true,
        sort: sortBySorting[blockData.sorting],
    };
    const { titles } = await graphQLFetch<GQLTitleGridTitlesQuery, GQLTitleGridTitlesQueryVariables>(
        gql`
            query TitleGridTitles(
                $filter: TitleFilter
                $genres: [Genre!]
                $isAnime: Boolean
                $isPlayable: Boolean
                $withoutDuplicates: Boolean
                $sort: [TitleSort!]
                $language: Language!
                $limit: Int!
            ) {
                titles(
                    filter: $filter
                    genres: $genres
                    isAnime: $isAnime
                    isPlayable: $isPlayable
                    withoutDuplicates: $withoutDuplicates
                    sort: $sort
                    language: $language
                    limit: $limit
                ) {
                    totalCount
                    nodes {
                        ...TitleCard
                    }
                }
            }
            ${titleCardFragment}
        `,
        { ...variables, language: getContentLanguage(language), limit: FIRST_PAGE_SIZE },
        libraryFetchOptions,
    );
    return { titles: titles.nodes, totalCount: titles.totalCount, variables };
}
