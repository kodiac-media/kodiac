import { gql } from "@dextinity/site-nextjs";
import { createGraphQLFetch } from "@src/util/graphQLClient";

import type { GQLItemsToWatchQuery, GQLItemsToWatchQueryVariables, GQLItemToWatchFragment } from "./itemsToWatch.generated";
import { waitForPlaybackReports } from "./playbackStates";

const graphQLFetch = createGraphQLFetch();

export const itemToWatchFragment = gql`
    fragment ItemToWatch on ItemToWatch {
        canContinue
        title {
            id
        }
        episode {
            id
            number
            season {
                id
                number
            }
        }
        state {
            itemId
            positionMs
            durationMs
            isWatched
            resumePositionMs
        }
    }
`;

/** Loads what the viewer watches next in each of the titles. */
export async function fetchItemsToWatch(titleIds: string[]): Promise<Map<string, GQLItemToWatchFragment>> {
    await waitForPlaybackReports();
    const { itemsToWatch } = await graphQLFetch<GQLItemsToWatchQuery, GQLItemsToWatchQueryVariables>(
        gql`
            query ItemsToWatch($titleIds: [ID!]!) {
                itemsToWatch(titleIds: $titleIds) {
                    ...ItemToWatch
                }
            }
            ${itemToWatchFragment}
        `,
        { titleIds },
    );
    return new Map(itemsToWatch.map((item) => [item.title.id, item]));
}

export function getWatchPath({ title, episode }: Pick<GQLItemToWatchFragment, "title" | "episode">): string {
    return `/watch/${episode?.id ?? title.id}`;
}
