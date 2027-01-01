import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
}

/** Whether the viewer has switched to another tab or minimized the window. */
export function useIsPageHidden(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => document.hidden,
        () => false,
    );
}
