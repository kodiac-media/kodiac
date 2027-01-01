import { useEffect, useState } from "react";

import { fetchItemsToWatch } from "./itemsToWatch";
import type { GQLItemToWatchFragment } from "./itemsToWatch.generated";

/** Loads what the viewer watches next in the browser, because pages are rendered in advance for all viewers. Returns `undefined` until then. */
export function useItemsToWatch(titleIds: string[]): ReadonlyMap<string, GQLItemToWatchFragment> | undefined {
    const [items, setItems] = useState<ReadonlyMap<string, GQLItemToWatchFragment>>();
    const key = titleIds.join(",");

    useEffect(() => {
        let isActive = true;
        fetchItemsToWatch(key.split(","))
            .then((newItems) => isActive && setItems(newItems))
            .catch(console.error);
        return () => {
            isActive = false;
        };
    }, [key]);

    return items;
}
