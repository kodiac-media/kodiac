import { gql } from "@dextinity/site-nextjs";
import { createGraphQLFetch } from "@src/util/graphQLClient";

import type {
    GQLEditionPlaybackStatesQuery,
    GQLEditionPlaybackStatesQueryVariables,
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
    /** Empty for the normal edition and for episodes */
    edition: string;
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

/** The player reports the last position when the viewer closes it, so requests would otherwise return the previous one. */
export async function waitForPlaybackReports(): Promise<void> {
    await pendingReports;
}

/** Loads the progress of movies and episodes by their IDs. Contains only items that the viewer has started. */
export async function fetchPlaybackStates(itemIds: string[]): Promise<Map<string, PlaybackState>> {
    await waitForPlaybackReports();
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

/** Loads the progress in each edition of a movie by the name of the edition. The last watched edition comes first. */
export async function fetchEditionPlaybackStates(titleId: string): Promise<Map<string, PlaybackState>> {
    await waitForPlaybackReports();
    const { editionPlaybackStates } = await graphQLFetch<GQLEditionPlaybackStatesQuery, GQLEditionPlaybackStatesQueryVariables>(
        gql`
            query EditionPlaybackStates($titleId: ID!) {
                editionPlaybackStates(titleId: $titleId) {
                    edition
                    itemId
                    positionMs
                    durationMs
                    isWatched
                    resumePositionMs
                }
            }
        `,
        { titleId },
    );
    return new Map(editionPlaybackStates.map((state) => [state.edition, state]));
}
