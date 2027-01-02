import { gql } from "@dextinity/site-nextjs";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { useEffect, useSyncExternalStore } from "react";

import type {
    GQLUpdateWatchlistMutation,
    GQLUpdateWatchlistMutationVariables,
    GQLWatchlistTitleIdsQuery,
    GQLWatchlistTitleIdsQueryVariables,
} from "./watchlist.generated";

const graphQLFetch = createGraphQLFetch();

/** `undefined` until it is loaded. All bookmarks of a page share it. */
let titleIds: ReadonlySet<string> | undefined;
let loading: Promise<void> | undefined;
let pendingUpdates: Promise<void> = Promise.resolve();
let version = 0;
const listeners = new Set<() => void>();

function setTitleIds(newTitleIds: ReadonlySet<string>) {
    titleIds = newTitleIds;
    listeners.forEach((listener) => listener());
}

function setSaved(titleId: string, isSaved: boolean) {
    const newTitleIds = new Set(titleIds);
    if (isSaved) {
        newTitleIds.add(titleId);
    } else {
        newTitleIds.delete(titleId);
    }
    setTitleIds(newTitleIds);
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

async function load() {
    const { watchlistTitleIds } = await graphQLFetch<GQLWatchlistTitleIdsQuery, GQLWatchlistTitleIdsQueryVariables>(gql`
        query WatchlistTitleIds {
            watchlistTitleIds
        }
    `);
    setTitleIds(new Set(watchlistTitleIds));
}

/** Whether the title is on the list of the viewer. The browser loads it, because pages are rendered in advance for all viewers. Returns `undefined` until then. */
export function useIsOnWatchlist(titleId: string): boolean | undefined {
    useEffect(() => {
        loading ??= load().catch((error: unknown) => {
            loading = undefined;
            console.error(error);
        });
    }, []);
    return useSyncExternalStore(
        subscribe,
        () => titleIds?.has(titleId),
        () => undefined,
    );
}

/** Changes with every click on a bookmark, so that lists of saved titles know when to load again. */
export function useWatchlistVersion(): number {
    return useSyncExternalStore(
        subscribe,
        () => version,
        () => 0,
    );
}

/** Shows the change immediately and takes it back if it fails. */
export function updateWatchlist(titleId: string, isSaved: boolean): void {
    version++;
    setSaved(titleId, isSaved);
    // One after the other, so that the last click wins
    pendingUpdates = pendingUpdates.then(async () => {
        try {
            const { updateWatchlist: isUpdated } = await graphQLFetch<GQLUpdateWatchlistMutation, GQLUpdateWatchlistMutationVariables>(
                gql`
                    mutation UpdateWatchlist($titleId: ID!, $isSaved: Boolean!) {
                        updateWatchlist(titleId: $titleId, isSaved: $isSaved)
                    }
                `,
                { titleId, isSaved },
                // The request continues when the viewer leaves the page
                { keepalive: true },
            );
            if (!isUpdated) {
                throw new Error(`The title ${titleId} does not exist anymore`);
            }
        } catch (error) {
            setSaved(titleId, !isSaved);
            console.error(error);
        }
    });
}

/** The viewer can save a title and open the list immediately, so requests would otherwise return the previous one. */
export async function waitForWatchlistUpdates(): Promise<void> {
    await pendingUpdates;
}
