import { useEffect, useState } from "react";

import { fetchPlaybackStates, type PlaybackState, usePlaybackVersion } from "./playbackStates";

const noStates: ReadonlyMap<string, PlaybackState> = new Map();

/** Loads the progress in the browser, because pages are rendered in advance for all viewers. */
export function usePlaybackStates(itemIds: string[]): ReadonlyMap<string, PlaybackState> {
    const [states, setStates] = useState(noStates);
    const version = usePlaybackVersion();
    const key = itemIds.join(",");

    useEffect(() => {
        if (key === "") {
            return;
        }
        let isActive = true;
        fetchPlaybackStates(key.split(","))
            .then((newStates) => isActive && setStates(newStates))
            .catch(console.error);
        return () => {
            isActive = false;
        };
    }, [key, version]);

    return states;
}
