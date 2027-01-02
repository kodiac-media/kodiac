import { useCallback, useEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";

import { type SearchResults, searchTitles } from "./searchTitles";

interface SearchState {
    search: string;
    /** Missing if the request failed */
    results?: SearchResults;
}

/** Keeps the last results until the next ones are there, so that the list does not flicker while typing. */
export function useTitleSearch(search: string, { isEnabled, onLoad }: { isEnabled: boolean; onLoad: () => void }) {
    const { locale } = useIntl();
    const [state, setState] = useState<SearchState>();
    const lastRequest = useRef(0);
    const shownRequest = useRef(0);
    const loadingMoreFor = useRef<SearchState>(undefined);

    useEffect(() => {
        if (!isEnabled) {
            return;
        }
        const request = ++lastRequest.current;
        const show = (newState: SearchState) => {
            // Results of previous letters are also shown on a slow connection, but never after newer ones
            if (request > shownRequest.current) {
                shownRequest.current = request;
                setState(newState);
                onLoad();
            }
        };
        searchTitles(search, locale).then(
            (results) => show({ search, results }),
            (error: unknown) => {
                console.error(error);
                show({ search });
            },
        );
    }, [search, locale, isEnabled, onLoad]);

    const loadMore = useCallback(async () => {
        if (!state?.results || loadingMoreFor.current === state) {
            return;
        }
        loadingMoreFor.current = state;
        try {
            const { titles } = state.results;
            const nextResults = await searchTitles(state.search, locale, titles.length);
            // A scan can move titles to the next page
            const newTitles = nextResults.titles.filter(({ id }) => titles.every((title) => title.id !== id));
            // Other results can be shown in the meantime
            setState((current) => (current === state ? { ...state, results: { ...nextResults, titles: [...titles, ...newTitles] } } : current));
        } catch (error) {
            console.error(error);
        } finally {
            if (loadingMoreFor.current === state) {
                loadingMoreFor.current = undefined;
            }
        }
    }, [state, locale]);

    return { state, isLoading: isEnabled && state?.search !== search, loadMore };
}
