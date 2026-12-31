import { useEffect } from "react";

import type { PlayerController } from "./PlayerController";

export const SKIP_SECONDS = 10;
const VOLUME_STEP = 0.1;

interface Options {
    controller: PlayerController | null;
    toggleFullscreen: () => void;
    onKeyDown: () => void;
}

export function usePlayerShortcuts({ controller, toggleFullscreen, onKeyDown }: Options): void {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            onKeyDown();
            if (!controller || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }
            const action = getAction(event.key, controller, toggleFullscreen);
            // The focused element already handles these keys
            const isPressingControl = event.key === " " && event.target instanceof Element && event.target.closest("button, a");
            if (action && !isPressingControl) {
                event.preventDefault();
                action();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [controller, toggleFullscreen, onKeyDown]);
}

function getAction(key: string, controller: PlayerController, toggleFullscreen: () => void): (() => void) | undefined {
    const changeVolume = (change: number) => controller.setVolume(controller.getState().volume + change);
    switch (key.toLowerCase()) {
        case " ":
        case "k":
            return controller.togglePlay;
        case "arrowleft":
        case "j":
            return () => controller.seekBy(-SKIP_SECONDS);
        case "arrowright":
        case "l":
            return () => controller.seekBy(SKIP_SECONDS);
        case "arrowup":
            return () => changeVolume(VOLUME_STEP);
        case "arrowdown":
            return () => changeVolume(-VOLUME_STEP);
        case "m":
            return controller.toggleMuted;
        case "f":
            return toggleFullscreen;
    }
}
