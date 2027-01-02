"use client";
import { type FocusEvent, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import styles from "./Tooltip.module.scss";

// Long enough that nothing opens while the mouse only passes by
const OPEN_DELAY_MS = 400;
/** Within this time after a tooltip, the next one opens without a delay, such as along a row of buttons */
const SKIP_DELAY_MS = 300;
/** Space for the arrow */
const GAP = 10;
const MARGIN = 12;
/** Keeps the arrow away from the round corners */
const MIN_ARROW_OFFSET = 18;

let lastClosedAt = -Infinity;

interface TooltipProps {
    /** Screen readers skip it, so the child needs its own name, such as an `aria-label` */
    text: string;
    /** For a child that currently shows something else in the same place, such as its menu */
    isDisabled?: boolean;
    /** Exactly one element */
    children: ReactNode;
}

/** Describes an element when the mouse stays on it or the keyboard focuses it. Use it instead of the attribute `title`. */
export const Tooltip = ({ text, isDisabled = false, children }: TooltipProps) => {
    const ref = useRef<HTMLSpanElement>(null);
    const timeoutRef = useRef<number>(undefined);
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

    useEffect(() => {
        if (!isOpen) {
            return;
        }
        const close = () => setIsOpen(false);
        const handleKeyDown = ({ key }: KeyboardEvent) => key === "Escape" && close();
        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("scroll", close, true);
        window.addEventListener("resize", close);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("scroll", close, true);
            window.removeEventListener("resize", close);
        };
    }, [isOpen]);

    const close = () => {
        window.clearTimeout(timeoutRef.current);
        setIsOpen(false);
    };

    return (
        <span
            ref={ref}
            className={styles.root}
            onPointerEnter={({ pointerType }: PointerEvent) => {
                if (pointerType !== "mouse") {
                    return;
                }
                window.clearTimeout(timeoutRef.current);
                const delay = performance.now() - lastClosedAt < SKIP_DELAY_MS ? 0 : OPEN_DELAY_MS;
                timeoutRef.current = window.setTimeout(() => setIsOpen(true), delay);
            }}
            onPointerLeave={() => {
                if (isOpen) {
                    lastClosedAt = performance.now();
                }
                close();
            }}
            onPointerDown={close}
            onFocus={({ target }: FocusEvent) => target.matches(":focus-visible") && setIsOpen(true)}
            onBlur={close}
        >
            {children}
            {isOpen && !isDisabled && <Bubble text={text} getAnchor={() => ref.current?.firstElementChild} />}
        </span>
    );
};

const Bubble = ({ text, getAnchor }: { text: string; getAnchor: () => Element | null | undefined }) => {
    const ref = useRef<HTMLSpanElement>(null);

    // After every render, because another text has another size
    useLayoutEffect(() => {
        const bubble = ref.current;
        const anchor = getAnchor()?.getBoundingClientRect();
        if (!bubble || !anchor) {
            return;
        }
        if (!bubble.matches(":popover-open")) {
            bubble.showPopover();
        }
        // Without the transform of the animation
        const { offsetWidth: width, offsetHeight: height } = bubble;
        const center = anchor.left + anchor.width / 2;
        const maxLeft = document.documentElement.clientWidth - MARGIN - width;
        const left = Math.max(MARGIN, Math.min(center - width / 2, maxLeft));
        const isBelow = anchor.top - GAP - height < MARGIN;
        const arrowOffset = Math.max(MIN_ARROW_OFFSET, Math.min(center - left, width - MIN_ARROW_OFFSET));

        bubble.dataset.placement = isBelow ? "below" : "above";
        bubble.style.left = `${left}px`;
        bubble.style.top = `${isBelow ? anchor.bottom + GAP : anchor.top - GAP - height}px`;
        bubble.style.setProperty("--arrow-offset", `${arrowOffset}px`);
    });

    return (
        // A popover is above everything else, is never cut off and also appears in fullscreen
        <span ref={ref} className={styles.bubble} popover="manual" aria-hidden>
            {text}
        </span>
    );
};
