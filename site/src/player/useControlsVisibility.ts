import { useCallback, useEffect, useRef, useState } from "react";

const HIDE_DELAY_MS = 3000;

/** Hides the controls after a while without input. */
export function useControlsVisibility(mustShow: boolean) {
    const [isVisible, setIsVisible] = useState(true);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    const showControls = useCallback(() => {
        clearTimeout(timer.current);
        setIsVisible(true);
        timer.current = setTimeout(() => setIsVisible(false), HIDE_DELAY_MS);
    }, []);

    const hideControls = useCallback(() => {
        clearTimeout(timer.current);
        setIsVisible(false);
    }, []);

    useEffect(() => {
        if (mustShow) {
            return;
        }
        // Playback has started or the menu was closed
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setIsVisible(false), HIDE_DELAY_MS);
        return () => {
            clearTimeout(timer.current);
            setIsVisible(true);
        };
    }, [mustShow]);

    return { areControlsVisible: mustShow || isVisible, showControls, hideControls };
}
