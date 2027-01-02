import { useEffect, useState } from "react";

import { fetchItemsToWatch } from "./itemsToWatch";
import type { GQLItemToWatchFragment } from "./itemsToWatch.generated";
import { usePlaybackVersion } from "./playbackStates";

/** Loads what the viewer watches next in the browser, because pages are rendered in advance for all viewers. Returns `undefined` until then. */
export function useItemsToWatch(titleIds: string[]): ReadonlyMap<string, GQLItemToWatchFragment> | undefined {
    const [items, setItems] = useState<ReadonlyMap<string, GQLItemToWatchFragment>>();
    const version = usePlaybackVersion();
    const key = titleIds.join(",");

    useEffect(() => {
        let isActive = true;
        fetchItemsToWatch(key.split(","))
            .then((newItems) => isActive && setItems(newItems))
            .catch(console.error);
        return () => {
            isActive = false;
        };
    }, [key, version]);

    return items;
}
