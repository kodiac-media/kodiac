import { useEffect, useState } from "react";

// The first image and the rest of the page load before
const DELAY_MS = 2500;

/** Returns the indexes whose images should be loaded in advance, so that the change to the next or previous title does not have to wait for them. */
export function usePreloadNeighbors({ index, count, isActive }: { index: number; count: number; isActive: boolean }): number[] {
    const [preloadedIndexes, setPreloadedIndexes] = useState<number[]>([]);

    useEffect(() => {
        if (!isActive || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }
        const timeout = window.setTimeout(() => setPreloadedIndexes([(index + 1) % count, (index - 1 + count) % count]), DELAY_MS);
        return () => window.clearTimeout(timeout);
    }, [index, count, isActive]);

    return preloadedIndexes;
}
