import { gql } from "@dextinity/site-nextjs";
import { createGraphQLFetch } from "@src/util/graphQLClient";

import type {
    GQLPlaybackStatesQuery,
    GQLPlaybackStatesQueryVariables,
    GQLReportPlaybackProgressMutation,
    GQLReportPlaybackProgressMutationVariables,
} from "./playbackStates.generated";

export type PlaybackState = GQLPlaybackStatesQuery["playbackStates"][number];

const graphQLFetch = createGraphQLFetch();

let pendingReports: Promise<unknown> = Promise.resolve();

interface Progress {
    itemId: string;
    positionMs: number;
    durationMs: number;
}

export function reportPlaybackProgress(input: Progress): void {
    const report = graphQLFetch<GQLReportPlaybackProgressMutation, GQLReportPlaybackProgressMutationVariables>(
        gql`
            mutation ReportPlaybackProgress($input: PlaybackProgressInput!) {
                reportPlaybackProgress(input: $input) {
                    itemId
                }
            }
        `,
        { input },
        // The request continues when the viewer leaves the page
        { keepalive: true },
    ).catch(console.error);
    pendingReports = Promise.all([pendingReports, report]);
}

/** Loads the progress of movies and episodes by their IDs. Contains only items that the viewer has started. */
export async function fetchPlaybackStates(itemIds: string[]): Promise<Map<string, PlaybackState>> {
    // The player reports the last position when the viewer closes it, so the next page would otherwise show the previous one
    await pendingReports;
    const { playbackStates } = await graphQLFetch<GQLPlaybackStatesQuery, GQLPlaybackStatesQueryVariables>(
        gql`
            query PlaybackStates($itemIds: [ID!]!) {
                playbackStates(itemIds: $itemIds) {
                    itemId
                    positionMs
                    durationMs
                    isWatched
                    resumePositionMs
                }
            }
        `,
        { itemIds },
    );
    return new Map(playbackStates.map((state) => [state.itemId, state]));
}
