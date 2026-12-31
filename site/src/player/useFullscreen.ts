import { type RefObject, useCallback, useEffect, useState } from "react";

/** iPhones only show the video element itself in fullscreen, with their own controls. */
interface AppleVideoElement extends HTMLVideoElement {
    webkitEnterFullscreen?: () => void;
}

export function useFullscreen(elementRef: RefObject<HTMLElement | null>) {
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        const handleChange = () => setIsFullscreen(document.fullscreenElement !== null);
        document.addEventListener("fullscreenchange", handleChange);
        return () => document.removeEventListener("fullscreenchange", handleChange);
    }, []);

    const toggleFullscreen = useCallback(() => {
        const element = elementRef.current;
        if (document.fullscreenElement) {
            void document.exitFullscreen();
        } else if (element?.requestFullscreen) {
            element.requestFullscreen().catch(console.error);
        } else {
            element?.querySelector<AppleVideoElement>("video")?.webkitEnterFullscreen?.();
        }
    }, [elementRef]);

    return { isFullscreen, toggleFullscreen };
}
