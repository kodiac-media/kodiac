import { gql } from "@dextinity/site-nextjs";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { useSyncExternalStore } from "react";

import type {
    GQLEditionPlaybackStatesQuery,
    GQLEditionPlaybackStatesQueryVariables,
    GQLPlaybackStatesQuery,
    GQLPlaybackStatesQueryVariables,
    GQLReportPlaybackProgressMutation,
    GQLReportPlaybackProgressMutationVariables,
    GQLResetPlaybackProgressMutation,
    GQLResetPlaybackProgressMutationVariables,
} from "./playbackStates.generated";

export type PlaybackState = GQLPlaybackStatesQuery["playbackStates"][number];

const graphQLFetch = createGraphQLFetch();

let pendingReports: Promise<unknown> = Promise.resolve();
let version = 0;
const listeners = new Set<() => void>();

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

/** Forgets how far the viewer is in a movie or series. Call `reloadPlaybackStates` afterwards, which allows to finish an animation before. */
export async function resetPlaybackProgress(titleId: string): Promise<void> {
    await waitForPlaybackReports();
    await graphQLFetch<GQLResetPlaybackProgressMutation, GQLResetPlaybackProgressMutationVariables>(
        gql`
            mutation ResetPlaybackProgress($titleId: ID!) {
                resetPlaybackProgress(titleId: $titleId)
            }
        `,
        { titleId },
        // The request continues when the viewer leaves the page
        { keepalive: true },
    );
}

/** Everything on the page that shows progress loads it again. */
export function reloadPlaybackStates(): void {
    version++;
    listeners.forEach((listener) => listener());
}

/** Changes when the progress has to be loaded again. */
export function usePlaybackVersion(): number {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => version,
        () => 0,
    );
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
