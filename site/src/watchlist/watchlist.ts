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

/** `undefined` until it is loaded. All buttons of a page share it. */
let titleIds: ReadonlySet<string> | undefined;
let loading: Promise<void> | undefined;
let pendingUpdates: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function setTitleIds(newTitleIds: ReadonlySet<string> | undefined) {
    titleIds = newTitleIds;
    listeners.forEach((listener) => listener());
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

/** Loads the watchlist in the browser, because pages are rendered in advance for all viewers. Returns `undefined` until then. */
export function useWatchlistTitleIds(): ReadonlySet<string> | undefined {
    useEffect(() => {
        loading ??= load().catch((error: unknown) => {
            loading = undefined;
            console.error(error);
        });
    }, []);
    return useSyncExternalStore(
        subscribe,
        () => titleIds,
        () => undefined,
    );
}

/** Shows the change immediately and takes it back if it fails. */
export async function updateWatchlist(titleId: string, isSaved: boolean): Promise<void> {
    const change = (shouldContain: boolean) => {
        const others = Array.from(titleIds ?? []).filter((id) => id !== titleId);
        setTitleIds(new Set(shouldContain ? [titleId, ...others] : others));
    };
    change(isSaved);
    const update = graphQLFetch<GQLUpdateWatchlistMutation, GQLUpdateWatchlistMutationVariables>(
        gql`
            mutation UpdateWatchlist($titleId: ID!, $isSaved: Boolean!) {
                updateWatchlist(titleId: $titleId, isSaved: $isSaved)
            }
        `,
        { titleId, isSaved },
        // The request continues when the viewer leaves the page
        { keepalive: true },
    ).catch((error: unknown) => {
        change(!isSaved);
        console.error(error);
    });
    pendingUpdates = Promise.all([pendingUpdates, update]);
    await update;
}

/** The viewer can save a title and go back immediately. */
export async function waitForWatchlistUpdates(): Promise<void> {
    await pendingUpdates;
}
