"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { getTitleImagePath } from "@src/library/titleImage";
import { useEffect, useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { GQLMediaBarTitleFragment } from "./MediaBarBlock.loader.generated";
import styles from "./MediaBarControls.module.scss";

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
    const thumbnailsRef = useRef<HTMLUListElement>(null);
    // Starts again with every title
    const progress = changesAutomatically && <span key={index} className={styles.progress} onAnimationEnd={() => onSelect(index + 1)} />;

    useEffect(() => {
        const list = thumbnailsRef.current;
        const thumbnail = list?.children[index];
        if (list && thumbnail instanceof HTMLElement) {
            // `scrollIntoView` would also scroll the page
            list.scrollTo({ left: thumbnail.offsetLeft - (list.clientWidth - thumbnail.clientWidth) / 2, behavior: "smooth" });
        }
    }, [index]);

    return (
        <div className={styles.root} onTouchStart={(event) => event.stopPropagation()}>
            {changesAutomatically && (
                <button
                    type="button"
                    className={`${styles.button} ${styles.pauseButton}`}
                    onClick={() => onPausedChange(!isPaused)}
                    aria-label={
                        isPaused
                            ? intl.formatMessage({ id: "mediaBar.start", defaultMessage: "Start automatic change" })
                            : intl.formatMessage({ id: "mediaBar.pause", defaultMessage: "Pause automatic change" })
                    }
                >
                    <SvgUse href={isPaused ? "/assets/icons/play.svg#root" : "/assets/icons/pause.svg#root"} width={20} height={20} />
                </button>
            )}
            <span className={styles.count}>
                <FormattedMessage id="mediaBar.count" defaultMessage="{number} / {count}" values={{ number: index + 1, count: titles.length }} />
            </span>
            {showThumbnails ? (
                <ul ref={thumbnailsRef} className={styles.thumbnails}>
                    {titles.map(({ id, name, backdrop256, poster256 }, thumbnailIndex) => {
                        const image = backdrop256 ?? poster256;
                        const isSelected = thumbnailIndex === index;
                        return (
                            <li key={id}>
                                <button
                                    type="button"
                                    className={styles.thumbnail}
                                    onClick={() => onSelect(thumbnailIndex)}
                                    aria-label={intl.formatMessage({ id: "mediaBar.show", defaultMessage: "Show {name}" }, { name })}
                                    aria-current={isSelected}
                                >
                                    {image && <img src={getTitleImagePath(image)} alt="" loading="lazy" decoding="async" fetchPriority="low" />}
                                    {isSelected && progress}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <>
                    <button
                        type="button"
                        className={styles.button}
                        onClick={() => onSelect(index - 1)}
                        aria-label={intl.formatMessage({ id: "mediaBar.previous", defaultMessage: "Previous title" })}
                    >
                        <SvgUse href="/assets/icons/arrow-left.svg#root" width={18} height={18} />
                    </button>
                    <button
                        type="button"
                        className={styles.button}
                        onClick={() => onSelect(index + 1)}
                        aria-label={intl.formatMessage({ id: "mediaBar.next", defaultMessage: "Next title" })}
                    >
                        <SvgUse href="/assets/icons/arrow-right.svg#root" width={18} height={18} />
                    </button>
                    {progress}
                </>
            )}
        </div>
    );
};
