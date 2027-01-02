"use client";
import { usePreview } from "@dextinity/site-nextjs";
import { Typography } from "@src/common/components/Typography";
import { SvgUse } from "@src/common/helpers/SvgUse";
import clsx from "clsx";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useIntl } from "react-intl";

import styles from "./Row.module.scss";

interface RowProps {
    heading: ReactNode;
    /** Next to the heading */
    link?: ReactNode;
    isLandscape?: boolean;
    children: ReactNode;
}

/** Cards side by side. Scrolls with arrows, a finger or the keyboard. The cards fly in when the viewer reaches the row. */
export const Row = ({ heading, link, isLandscape = false, children }: RowProps) => {
    const intl = useIntl();
    const headingId = useId();
    const rootRef = useRef<HTMLElement>(null);
    const trackRef = useRef<HTMLUListElement>(null);
    // The block preview updates while someone edits the page, so it shows no entrance
    const hasEntrance = usePreview().previewType !== "BlockPreview";
    const [isReached, setIsReached] = useState(false);
    const [{ hasPrevious, hasNext }, setPosition] = useState({ hasPrevious: false, hasNext: false });

    useEffect(() => {
        const root = rootRef.current;
        if (!root) {
            return;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some(({ isIntersecting }) => isIntersecting)) {
                    setIsReached(true);
                    observer.disconnect();
                }
            },
            // A part of the row has to be visible, otherwise nobody sees the animation
            { rootMargin: "0px 0px -80px" },
        );
        observer.observe(root);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const track = trackRef.current;
        if (!track) {
            return;
        }
        const update = () => {
            const end = track.scrollWidth - track.clientWidth;
            // Browsers round the position
            setPosition({ hasPrevious: track.scrollLeft > 1, hasNext: track.scrollLeft < end - 1 });
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(track);
        track.addEventListener("scroll", update, { passive: true });
        return () => {
            observer.disconnect();
            track.removeEventListener("scroll", update);
        };
    }, [children]);

    /** Moves by all cards that are completely visible, so that the first one is below the heading again. */
    const scroll = (direction: 1 | -1) => {
        const track = trackRef.current;
        if (!track) {
            return;
        }
        const gutter = parseFloat(getComputedStyle(track).paddingLeft);
        const visibleWidth = track.clientWidth - 2 * gutter;
        const start = track.scrollLeft;
        const cards = Array.from(track.children, (card) => {
            const left = (card as HTMLElement).offsetLeft - gutter;
            return { left, right: left + (card as HTMLElement).offsetWidth };
        });
        // Browsers round the position
        const target =
            direction === 1
                ? cards.find(({ left, right }) => left > start + 1 && right > start + visibleWidth + 1)
                : cards.find(({ left }) => left >= start - visibleWidth - 1);
        const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        track.scrollTo({ left: target?.left, behavior: isReduced ? "auto" : "smooth" });
    };

    return (
        <section
            ref={rootRef}
            className={clsx(
                styles.root,
                isLandscape && styles["root--landscape"],
                hasEntrance && (isReached ? styles["root--entering"] : styles["root--waiting"]),
            )}
            aria-labelledby={headingId}
        >
            <div className={styles.header}>
                <Typography variant="headline550" as="h2" id={headingId} className={styles.heading}>
                    {heading}
                </Typography>
                {link}
            </div>
            <div className={styles.viewport}>
                <button
                    type="button"
                    className={clsx(styles.arrow, styles["arrow--previous"])}
                    hidden={!hasPrevious}
                    onClick={() => scroll(-1)}
                    aria-label={intl.formatMessage({ id: "row.previous", defaultMessage: "Scroll back" })}
                >
                    <span className={styles.circle}>
                        <SvgUse href="/assets/icons/chevron-left.svg#root" width={28} height={28} />
                    </span>
                </button>
                <ul ref={trackRef} className={clsx(styles.track, hasPrevious && styles["track--hasPrevious"], hasNext && styles["track--hasNext"])}>
                    {children}
                </ul>
                <button
                    type="button"
                    className={clsx(styles.arrow, styles["arrow--next"])}
                    hidden={!hasNext}
                    onClick={() => scroll(1)}
                    aria-label={intl.formatMessage({ id: "row.next", defaultMessage: "Scroll forward" })}
                >
                    <span className={styles.circle}>
                        <SvgUse href="/assets/icons/chevron-right.svg#root" width={28} height={28} />
                    </span>
                </button>
            </div>
        </section>
    );
};
