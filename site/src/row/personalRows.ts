import { gql } from "@dextinity/site-nextjs";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { itemToWatchFragment } from "@src/playback/itemsToWatch";
import { waitForPlaybackReports } from "@src/playback/playbackStates";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { waitForWatchlistUpdates } from "@src/watchlist/watchlist";

import type {
    GQLContinueWatchingRowQuery,
    GQLContinueWatchingRowQueryVariables,
    GQLRecommendationRowQuery,
    GQLRecommendationRowQueryVariables,
    GQLWatchlistRowQuery,
    GQLWatchlistRowQueryVariables,
} from "./personalRows.generated";
import { rowLandscapeFragment, rowPosterFragment } from "./RowCard.fragment";

const graphQLFetch = createGraphQLFetch();

export async function fetchContinueWatching(language: string) {
    await waitForPlaybackReports();
    const { startedItems } = await graphQLFetch<GQLContinueWatchingRowQuery, GQLContinueWatchingRowQueryVariables>(
        gql`
            query ContinueWatchingRow($language: Language!) {
                startedItems {
                    ...ItemToWatch
                    title {
                        ...RowLandscape
                    }
                    episode {
                        name(language: $language)
                    }
                }
            }
            ${itemToWatchFragment}
            ${rowLandscapeFragment}
        `,
        { language: getContentLanguage(language) },
    );
    return startedItems;
}

export async function fetchWatchlistRow(language: string) {
    await waitForWatchlistUpdates();
    const { watchlist } = await graphQLFetch<GQLWatchlistRowQuery, GQLWatchlistRowQueryVariables>(
        gql`
            query WatchlistRow($language: Language!) {
                watchlist(limit: 20) {
                    ...RowPoster
                }
            }
            ${rowPosterFragment}
        `,
        { language: getContentLanguage(language) },
    );
    return watchlist;
}

export async function fetchRecommendation(language: string) {
    await waitForPlaybackReports();
    const { recommendation } = await graphQLFetch<GQLRecommendationRowQuery, GQLRecommendationRowQueryVariables>(
        gql`
            query RecommendationRow($language: Language!) {
                recommendation {
                    basedOn {
                        id
                        name(language: $language)
                    }
                    titles {
                        ...RowPoster
                    }
                }
            }
            ${rowPosterFragment}
        `,
        { language: getContentLanguage(language) },
    );
    return recommendation;
}
