import { type BlockLoaderOptions, gql } from "@dextinity/site-nextjs";
import type { TitleRowBlockData } from "@src/blocks.generated";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { libraryFetchOptions } from "@src/library/libraryFetchOptions";
import { rowLandscapeFragment, rowPosterFragment } from "@src/row/RowCard.fragment";

import type {
    GQLTitleRowTitlesQuery,
    GQLTitleRowTitlesQueryVariables,
    GQLUpcomingEpisodesRowQuery,
    GQLUpcomingEpisodesRowQueryVariables,
} from "./TitleRowBlock.loader.generated";
import { getTitleSelectionVariables, sortBySelection } from "./titleSelection";

export interface LoadedTitleRow {
    titles: GQLTitleRowTitlesQuery["titles"]["nodes"];
    upcomingEpisodes: GQLUpcomingEpisodesRowQuery["upcomingEpisodes"];
}

/** Loads what is the same for everyone. The browser loads the other rows. */
export async function loadTitleRow(
    { blockData: { content, selection }, graphQLFetch }: BlockLoaderOptions<TitleRowBlockData>,
    language: string,
): Promise<LoadedTitleRow> {
    const loaded: LoadedTitleRow = { titles: [], upcomingEpisodes: [] };
    if (content === "upcomingEpisodes") {
        const { upcomingEpisodes } = await graphQLFetch<GQLUpcomingEpisodesRowQuery, GQLUpcomingEpisodesRowQueryVariables>(
            gql`
                query UpcomingEpisodesRow($language: Language!) {
                    upcomingEpisodes {
                        title {
                            ...RowLandscape
                        }
                        episode {
                            id
                            number
                            airDate
                            season {
                                id
                                number
                            }
                        }
                    }
                }
                ${rowLandscapeFragment}
            `,
            { language: getContentLanguage(language) },
            libraryFetchOptions,
        );
        return { ...loaded, upcomingEpisodes };
    }
    const variables = content === "titles" ? getTitleSelectionVariables(selection) : null;
    if (!variables) {
        return loaded;
    }
    const { titles } = await graphQLFetch<GQLTitleRowTitlesQuery, GQLTitleRowTitlesQueryVariables>(
        gql`
            query TitleRowTitles(
                $filter: TitleFilter
                $genres: [Genre!]
                $isAnime: Boolean
                $language: Language!
                $limit: Int!
                $sort: [TitleSort!]
            ) {
                titles(
                    filter: $filter
                    genres: $genres
                    isAnime: $isAnime
                    isPlayable: true
                    withoutDuplicates: true
                    language: $language
                    limit: $limit
                    sort: $sort
                ) {
                    nodes {
                        ...RowPoster
                    }
                }
            }
            ${rowPosterFragment}
        `,
        { ...variables, language: getContentLanguage(language) },
        libraryFetchOptions,
    );
    return { ...loaded, titles: sortBySelection(titles.nodes, selection) };
}
