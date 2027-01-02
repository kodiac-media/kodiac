"use client";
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

/** Cards side by side. Scrolls with arrows, a finger or the keyboard. */
export const Row = ({ heading, link, isLandscape = false, children }: RowProps) => {
    const intl = useIntl();
    const headingId = useId();
    const trackRef = useRef<HTMLUListElement>(null);
    const [{ hasPrevious, hasNext }, setPosition] = useState({ hasPrevious: false, hasNext: false });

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
        <section className={clsx(styles.root, isLandscape && styles["root--landscape"])} aria-labelledby={headingId}>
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
