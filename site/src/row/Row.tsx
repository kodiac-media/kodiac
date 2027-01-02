"use client";
import { Typography } from "@src/common/components/Typography";
import { SvgUse } from "@src/common/helpers/SvgUse";
import clsx from "clsx";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useIntl } from "react-intl";

import styles from "./Row.module.scss";

/** Leaves a part of the last card visible, so that the viewer keeps the overview. */
const PAGE_SHARE = 0.85;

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

    const scroll = (direction: 1 | -1) => {
        const track = trackRef.current;
        const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        track?.scrollBy({ left: direction * track.clientWidth * PAGE_SHARE, behavior: isReduced ? "auto" : "smooth" });
    };

    return (
        <section className={clsx(styles.root, isLandscape && styles["root--landscape"])} aria-labelledby={headingId}>
            <div className={styles.header}>
                <Typography variant="headline450" as="h2" id={headingId}>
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
                    <SvgUse href="/assets/icons/chevron-left.svg#root" width={28} height={28} />
                </button>
                <ul ref={trackRef} className={styles.track}>
                    {children}
                </ul>
                <button
                    type="button"
                    className={clsx(styles.arrow, styles["arrow--next"])}
                    hidden={!hasNext}
                    onClick={() => scroll(1)}
                    aria-label={intl.formatMessage({ id: "row.next", defaultMessage: "Scroll forward" })}
                >
                    <SvgUse href="/assets/icons/chevron-right.svg#root" width={28} height={28} />
                </button>
            </div>
        </section>
    );
};
