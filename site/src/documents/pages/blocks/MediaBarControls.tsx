"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { getTitleImagePath } from "@src/library/titleImage";
import clsx from "clsx";
import { useEffect, useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { GQLMediaBarTitleFragment } from "./MediaBarBlock.loader.generated";
import styles from "./MediaBarControls.module.scss";

// With more titles, the bars would be too small to hit
const MAX_BARS = 10;

interface MediaBarControlsProps {
    titles: GQLMediaBarTitleFragment[];
    index: number;
    onSelect: (index: number) => void;
    showThumbnails: boolean;
    changesAutomatically: boolean;
    isPaused: boolean;
    onPausedChange: (isPaused: boolean) => void;
}

export const MediaBarControls = ({
    titles,
    index,
    onSelect,
    showThumbnails,
    changesAutomatically,
    isPaused,
    onPausedChange,
}: MediaBarControlsProps) => {
    const intl = useIntl();
    const canSelectDirectly = showThumbnails || titles.length <= MAX_BARS;
    const thumbnailsRef = useRef<HTMLUListElement>(null);
    // Starts again with every title
    const progress = (
        <span
            key={index}
            className={clsx(styles.progress, !changesAutomatically && styles.isStill)}
            onAnimationEnd={changesAutomatically ? () => onSelect(index + 1) : undefined}
        />
    );

    useEffect(() => {
        const list = thumbnailsRef.current;
        const thumbnail = list?.children[index];
        if (list && thumbnail instanceof HTMLElement) {
            // `scrollIntoView` would also scroll the page
            list.scrollTo({ left: thumbnail.offsetLeft - (list.clientWidth - thumbnail.clientWidth) / 2, behavior: "smooth" });
        }
    }, [index]);

    const getSelectButtonProps = (titleIndex: number) => ({
        type: "button" as const,
        onClick: () => onSelect(titleIndex),
        "aria-label": intl.formatMessage({ id: "mediaBar.show", defaultMessage: "Show {name}" }, { name: titles[titleIndex].name }),
        "aria-current": titleIndex === index,
    });

    return (
        <div className={styles.root}>
            {showThumbnails ? (
                // Scrolling the thumbnails must not change the title
                <ul ref={thumbnailsRef} className={clsx(styles.list, styles.thumbnails)} onTouchStart={(event) => event.stopPropagation()}>
                    {titles.map(({ id, backdrop256, poster256 }, titleIndex) => {
                        const image = backdrop256 ?? poster256;
                        return (
                            <li key={id}>
                                <button {...getSelectButtonProps(titleIndex)} className={styles.thumbnail}>
                                    {image && <img src={getTitleImagePath(image)} alt="" loading="lazy" decoding="async" fetchPriority="low" />}
                                    {titleIndex === index && changesAutomatically && progress}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : canSelectDirectly ? (
                <ul className={clsx(styles.list, styles.bars)}>
                    {titles.map(({ id }, titleIndex) => (
                        <li key={id}>
                            <button {...getSelectButtonProps(titleIndex)} className={styles.bar}>
                                <span className={styles.track}>{titleIndex === index && progress}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className={styles.count}>
                    <FormattedMessage id="mediaBar.count" defaultMessage="{number} / {count}" values={{ number: index + 1, count: titles.length }} />
                    {changesAutomatically && <span className={styles.track}>{progress}</span>}
                </div>
            )}
            <div className={styles.buttons}>
                <button
                    type="button"
                    className={clsx(styles.button, canSelectDirectly && styles.isHiddenOnPhone)}
                    onClick={() => onSelect(index - 1)}
                    aria-label={intl.formatMessage({ id: "mediaBar.previous", defaultMessage: "Previous title" })}
                >
                    <SvgUse href="/assets/icons/arrow-left.svg#root" width={18} height={18} />
                </button>
                {changesAutomatically && (
                    <button
                        type="button"
                        className={clsx(styles.button, styles.pauseButton)}
                        onClick={() => onPausedChange(!isPaused)}
                        aria-label={
                            isPaused
                                ? intl.formatMessage({ id: "mediaBar.start", defaultMessage: "Start automatic change" })
                                : intl.formatMessage({ id: "mediaBar.pause", defaultMessage: "Pause automatic change" })
                        }
                    >
                        <SvgUse href={isPaused ? "/assets/icons/play.svg#root" : "/assets/icons/pause.svg#root"} width={18} height={18} />
                    </button>
                )}
                <button
                    type="button"
                    className={clsx(styles.button, canSelectDirectly && styles.isHiddenOnPhone)}
                    onClick={() => onSelect(index + 1)}
                    aria-label={intl.formatMessage({ id: "mediaBar.next", defaultMessage: "Next title" })}
                >
                    <SvgUse href="/assets/icons/arrow-right.svg#root" width={18} height={18} />
                </button>
            </div>
        </div>
    );
};
