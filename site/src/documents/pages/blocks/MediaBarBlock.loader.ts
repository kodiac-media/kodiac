import { type BlockLoaderOptions, gql } from "@dextinity/site-nextjs";
import type { MediaBarBlockData } from "@src/blocks.generated";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { libraryFetchOptions } from "@src/library/libraryFetchOptions";
import { mainRatingFragment } from "@src/title/MainRating.fragment";
import { titleLogoFragment } from "@src/title/TitleLogo.fragment";

import type { GQLMediaBarTitleFragment, GQLMediaBarTitlesQuery, GQLMediaBarTitlesQueryVariables } from "./MediaBarBlock.loader.generated";
import { getTitleSelectionVariables, sortBySelection } from "./titleSelection";

const mediaBarTitleFragment = gql`
    fragment MediaBarTitle on Title {
        id
        type
        name(language: $language)
        overview(language: $language)
        year
        runtimeMinutes
        genres
        badge
        ...MainRating
        seasons {
            id
            number
        }
        ...TitleLogo
        backdrop256: backdropUrl(width: 256)
        backdrop828: backdropUrl(width: 828)
        backdrop1200: backdropUrl(width: 1200)
        backdrop1920: backdropUrl(width: 1920)
        backdrop2560: backdropUrl(width: 2560)
        poster64: posterUrl(width: 64)
        poster256: posterUrl(width: 256)
        poster384: posterUrl(width: 384)
        poster640: posterUrl(width: 640)
    }
    ${mainRatingFragment}
    ${titleLogoFragment}
`;

/** Loads only titles that can be played. Chosen titles that do not exist any more are left out. */
export async function loadMediaBar(
    { blockData: { selection }, graphQLFetch }: BlockLoaderOptions<MediaBarBlockData>,
    language: string,
): Promise<GQLMediaBarTitleFragment[]> {
    const variables = getTitleSelectionVariables(selection);
    if (!variables) {
        return [];
    }
    const { titles } = await graphQLFetch<GQLMediaBarTitlesQuery, GQLMediaBarTitlesQueryVariables>(
        gql`
            query MediaBarTitles(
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
                        ...MediaBarTitle
                    }
                }
            }
            ${mediaBarTitleFragment}
        `,
        { ...variables, language: getContentLanguage(language) },
        libraryFetchOptions,
    );
    return sortBySelection(titles.nodes, selection);
}
