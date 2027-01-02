import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";

// Long enough that nothing opens while the mouse only passes by
const OPEN_DELAY_MS = 400;
/** A bit longer than the transition in `LandscapePreview.module.scss`, which starts with the next frame */
const CLOSE_DURATION_MS = 260;
const SCALE = 1.4;
const MIN_WIDTH = 340;
const MARGIN = 12;

export interface PreviewPosition {
    /** Image of the card in the document, so that the preview scrolls with the page. The preview grows out of it. */
    image: { left: number; top: number; width: number };
    /** Left edge of the open preview */
    left: number;
    /** Middle of the open preview */
    centerY: number;
    width: number;
}

/**
 * Opens a preview on top of a card when the mouse stays on it. A portal inside the card keeps it open, because React passes its events on.
 * While it closes, `position` is still set.
 */
export function useHoverPreview<Card extends HTMLElement, Image extends HTMLElement>({ isEnabled }: { isEnabled: boolean }) {
    const ref = useRef<Card>(null);
    const imageRef = useRef<Image>(null);
    const timeoutRef = useRef<number>(undefined);
    const [position, setPosition] = useState<PreviewPosition | null>(null);
    const [isClosing, setIsClosing] = useState(false);
    const isOpen = position !== null;

    const remove = useCallback(() => {
        window.clearTimeout(timeoutRef.current);
        setPosition(null);
        setIsClosing(false);
    }, []);

    const close = useCallback(() => {
        window.clearTimeout(timeoutRef.current);
        const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        setIsClosing(true);
        timeoutRef.current = window.setTimeout(remove, isReduced ? 0 : CLOSE_DURATION_MS);
    }, [remove]);

    const measure = useCallback(() => {
        if (ref.current && imageRef.current) {
            setPosition(getPosition(ref.current.getBoundingClientRect(), imageRef.current.getBoundingClientRect()));
        }
    }, []);

    useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

    useEffect(() => {
        if (!isOpen) {
            return;
        }
        const handleKeyDown = ({ key }: KeyboardEvent) => key === "Escape" && close();
        // The preview moves with the page, but not with the row
        const handleScroll = ({ target }: Event) => target !== document && remove();
        // A bookmark can open or close the row of saved titles, which moves the card
        let isFirstCall = true;
        const observer = new ResizeObserver(() => {
            if (!isFirstCall) {
                measure();
            }
            isFirstCall = false;
        });
        observer.observe(document.body);
        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("scroll", handleScroll, true);
        window.addEventListener("resize", remove);
        return () => {
            observer.disconnect();
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("scroll", handleScroll, true);
            window.removeEventListener("resize", remove);
        };
    }, [isOpen, close, remove, measure]);

    const handlers = {
        onPointerEnter: ({ pointerType }: PointerEvent) => {
            if (!isEnabled || pointerType !== "mouse") {
                return;
            }
            window.clearTimeout(timeoutRef.current);
            timeoutRef.current = window.setTimeout(() => {
                setIsClosing(false);
                measure();
            }, OPEN_DELAY_MS);
        },
        onPointerLeave: close,
    };

    return { ref, imageRef, position, isClosing, close, handlers };
}

function getPosition(card: DOMRect, image: DOMRect): PreviewPosition {
    const pageWidth = document.documentElement.clientWidth;
    const width = Math.min(Math.max(card.width * SCALE, MIN_WIDTH), pageWidth - 2 * MARGIN);
    const left = card.left + (card.width - width) / 2;
    return {
        image: { left: image.left + window.scrollX, top: image.top + window.scrollY, width: image.width },
        left: Math.min(Math.max(left, MARGIN), pageWidth - MARGIN - width) + window.scrollX,
        centerY: card.top + card.height / 2 + window.scrollY,
        width,
    };
}
