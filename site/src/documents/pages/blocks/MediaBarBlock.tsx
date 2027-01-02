"use client";
import { PreviewSkeleton, type PropsWithData, usePreview, withPreview } from "@dextinity/site-nextjs";
import type { MediaBarBlockData } from "@src/blocks.generated";
import { PageLayout } from "@src/layout/PageLayout";
import { useItemsToWatch } from "@src/playback/useItemsToWatch";
import clsx from "clsx";
import { type CSSProperties, type TouchEvent, useRef, useState } from "react";
import { useIntl } from "react-intl";

import { MediaBarBackdrop } from "./MediaBarBackdrop";
import type { GQLMediaBarTitleFragment } from "./MediaBarBlock.loader.generated";
import styles from "./MediaBarBlock.module.scss";
import { MediaBarControls } from "./MediaBarControls";
import { MediaBarTitle, MediaBarTitlePlaceholder } from "./MediaBarTitle";
import { useIsPageHidden } from "./useIsPageHidden";
import { usePreloadNeighbors } from "./usePreloadNeighbors";

const SWIPE_DISTANCE_PX = 50;

export const MediaBarBlock = withPreview(
    ({ data: { loaded: titles, ...settings } }: PropsWithData<MediaBarBlockData & { loaded: GQLMediaBarTitleFragment[] }>) => {
        const intl = useIntl();
        return (
            <PreviewSkeleton
                hasContent={titles.length > 0}
                title={intl.formatMessage({ id: "mediaBar.empty", defaultMessage: "No title to show" })}
                height={400}
            >
                {titles.length > 0 && <MediaBar titles={titles} settings={settings} />}
            </PreviewSkeleton>
        );
    },
    { label: "Media bar" },
);

interface MediaBarProps {
    titles: GQLMediaBarTitleFragment[];
    settings: MediaBarBlockData;
}

/** Shows one title at a time. The next one follows when the animation in `MediaBarProgress` ends. */
const MediaBar = ({ titles, settings }: MediaBarProps) => {
    const intl = useIntl();
    const [{ index: selectedIndex, previousIndex }, setSelection] = useState<{ index: number; previousIndex?: number }>({ index: 0 });
    const [isPaused, setIsPaused] = useState(false);
    const isPageHidden = useIsPageHidden();
    // The block preview updates while someone edits the page, so it shows no entrance
    const hasEntrance = usePreview().previewType !== "BlockPreview";
    const items = useItemsToWatch(titles.map(({ id }) => id));
    const touchStart = useRef<{ x: number; y: number }>(undefined);

    // The preview in the admin can remove titles while the block is shown
    const index = Math.min(selectedIndex, titles.length - 1);
    const changesAutomatically = settings.changesAutomatically && titles.length > 1;
    const isChanging = changesAutomatically && !isPaused && !isPageHidden;
    const preloadedIndexes = usePreloadNeighbors({ index, count: titles.length, isActive: isChanging });
    const [visitedIndexes, setVisitedIndexes] = useState([0]);

    const select = (newIndex: number) => {
        const nextIndex = (newIndex + titles.length) % titles.length;
        if (nextIndex !== index) {
            setVisitedIndexes((current) => [...current, nextIndex]);
            setSelection({ index: nextIndex, previousIndex: index });
        }
    };

    const handleTouchStart = ({ touches }: TouchEvent) => {
        touchStart.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : undefined;
    };
    const handleTouchEnd = ({ changedTouches }: TouchEvent) => {
        if (touchStart.current) {
            const x = changedTouches[0].clientX - touchStart.current.x;
            const y = changedTouches[0].clientY - touchStart.current.y;
            if (Math.abs(x) > SWIPE_DISTANCE_PX && Math.abs(x) > Math.abs(y) * 1.5) {
                select(index + (x < 0 ? 1 : -1));
            }
        }
        touchStart.current = undefined;
    };

    return (
        <section
            data-has-image-at-top
            className={styles.root}
            style={{ "--duration": `${settings.secondsPerTitle}s`, "--play-state": isChanging ? "running" : "paused" } as CSSProperties}
            aria-roledescription={intl.formatMessage({ id: "mediaBar.carousel", defaultMessage: "carousel" })}
            aria-label={intl.formatMessage({ id: "mediaBar.label", defaultMessage: "Featured titles" })}
        >
            {titles.map(
                (backdropTitle, backdropIndex) =>
                    (visitedIndexes.includes(backdropIndex) || preloadedIndexes.includes(backdropIndex)) && (
                        <MediaBarBackdrop
                            key={backdropTitle.id}
                            title={backdropTitle}
                            isInitial={backdropIndex === 0}
                            hasEntrance={hasEntrance && previousIndex === undefined}
                            fadesIn={previousIndex !== undefined}
                            isSelected={backdropIndex === index}
                            isPrevious={backdropIndex === previousIndex}
                        />
                    ),
            )}
            <PageLayout grid className={styles.layout} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
                <div className={styles.content}>
                    {/* Screen readers announce a title that the viewer has selected, but not every automatic change */}
                    <div
                        className={clsx(styles.title, settings.textPosition && styles[`title--${settings.textPosition}`])}
                        aria-live={isChanging ? "off" : "polite"}
                    >
                        {titles.map((currentTitle, titleIndex) =>
                            titleIndex === index || titleIndex === previousIndex ? (
                                <MediaBarTitle
                                    key={currentTitle.id}
                                    title={currentTitle}
                                    item={items?.get(currentTitle.id)}
                                    settings={settings}
                                    isInitial={previousIndex === undefined}
                                    hasEntrance={hasEntrance && previousIndex === undefined}
                                    isPrevious={titleIndex !== index}
                                />
                            ) : (
                                <MediaBarTitlePlaceholder
                                    key={currentTitle.id}
                                    title={currentTitle}
                                    settings={settings}
                                    loadsLogo={preloadedIndexes.includes(titleIndex)}
                                />
                            ),
                        )}
                    </div>
                    {titles.length > 1 && (
                        <MediaBarControls
                            titles={titles}
                            index={index}
                            onSelect={select}
                            showThumbnails={settings.showThumbnails}
                            changesAutomatically={changesAutomatically}
                            isPaused={isPaused}
                            onPausedChange={setIsPaused}
                            hasEntrance={hasEntrance}
                        />
                    )}
                </div>
            </PageLayout>
        </section>
    );
};
