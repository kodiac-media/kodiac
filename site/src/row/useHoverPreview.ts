import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";

// Long enough that nothing opens while the mouse only passes by
const OPEN_DELAY_MS = 400;
const SCALE = 1.4;
const MIN_WIDTH = 340;
const MARGIN = 12;

export interface PreviewPosition {
    /** In the document, so that the preview scrolls with the page */
    left: number;
    /** Middle of the card */
    centerY: number;
    width: number;
    /** Size of the card in relation to the preview, from which the preview grows */
    startScale: number;
}

/** Opens a preview on top of a card when the mouse stays on it. A portal inside the card keeps it open, because React passes its events on. */
export function useHoverPreview<Element extends HTMLElement>({ isEnabled }: { isEnabled: boolean }) {
    const ref = useRef<Element>(null);
    const timeoutRef = useRef<number>(undefined);
    const [position, setPosition] = useState<PreviewPosition | null>(null);

    const close = useCallback(() => {
        window.clearTimeout(timeoutRef.current);
        setPosition(null);
    }, []);

    useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

    useEffect(() => {
        if (!position) {
            return;
        }
        const handleKeyDown = ({ key }: KeyboardEvent) => key === "Escape" && close();
        // The preview moves with the page, but not with the row
        const handleScroll = ({ target }: Event) => target !== document && close();
        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("scroll", handleScroll, true);
        window.addEventListener("resize", close);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("scroll", handleScroll, true);
            window.removeEventListener("resize", close);
        };
    }, [position, close]);

    const handlers = {
        onPointerEnter: ({ pointerType }: PointerEvent) => {
            if (!isEnabled || pointerType !== "mouse") {
                return;
            }
            window.clearTimeout(timeoutRef.current);
            timeoutRef.current = window.setTimeout(() => ref.current && setPosition(getPosition(ref.current.getBoundingClientRect())), OPEN_DELAY_MS);
        },
        onPointerLeave: close,
    };

    return { ref, position, handlers };
}

function getPosition(card: DOMRect): PreviewPosition {
    const pageWidth = document.documentElement.clientWidth;
    const width = Math.min(Math.max(card.width * SCALE, MIN_WIDTH), pageWidth - 2 * MARGIN);
    const left = card.left + (card.width - width) / 2;
    return {
        left: Math.min(Math.max(left, MARGIN), pageWidth - MARGIN - width) + window.scrollX,
        centerY: card.top + card.height / 2 + window.scrollY,
        width,
        startScale: card.width / width,
    };
}
