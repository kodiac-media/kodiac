import { useEffect, useState } from "react";

// The first image and the rest of the page load before
const DELAY_MS = 2500;

/** Returns the index whose image should be loaded in advance, so that the automatic change does not have to wait for it. */
export function usePreloadNext({ index, count, isActive }: { index: number; count: number; isActive: boolean }): number | undefined {
    const [preloadedIndex, setPreloadedIndex] = useState<number>();

    useEffect(() => {
        if (!isActive || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }
        const timeout = window.setTimeout(() => setPreloadedIndex((index + 1) % count), DELAY_MS);
        return () => window.clearTimeout(timeout);
    }, [index, count, isActive]);

    return preloadedIndex;
}
