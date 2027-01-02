"use client";
import { createSrcSet, getTitleImagePath } from "@src/library/titleImage";
import clsx from "clsx";
import { useState } from "react";

import styles from "./MediaBarBackdrop.module.scss";
import type { GQLMediaBarTitleFragment } from "./MediaBarBlock.loader.generated";

interface MediaBarBackdropProps {
    title: GQLMediaBarTitleFragment;
    /** Part of the page from the server */
    isInitial: boolean;
    /** Appears with an animation when the page opens */
    hasEntrance: boolean;
    /** Appears above the previous one when it is selected */
    fadesIn: boolean;
    isSelected: boolean;
    /** Stays visible until the selected one is loaded */
    isPrevious: boolean;
}

/** The image behind a title. Without a backdrop, it is the poster, which is blurred to fill the whole width. */
export const MediaBarBackdrop = ({ title, isInitial, hasEntrance, fadesIn, isSelected, isPrevious }: MediaBarBackdropProps) => {
    const { backdrop256, backdrop828, backdrop1200, backdrop1920, backdrop2560, poster64, poster256, poster384, poster640 } = title;
    const hasBackdrop = backdrop828 && backdrop1200 && backdrop1920 && backdrop2560;
    const hasPoster = poster64 && poster256 && poster384 && poster640;
    const [isLoaded, setIsLoaded] = useState(isInitial || (!hasBackdrop && !hasPoster));
    const imageProps = {
        alt: "",
        decoding: "async",
        fetchPriority: isInitial ? "high" : undefined,
        onLoad: () => setIsLoaded(true),
        // A missing image must not keep the previous one behind the text
        onError: () => setIsLoaded(true),
    } as const;

    return (
        <div
            className={clsx(
                styles.root,
                hasEntrance && styles.hasEntrance,
                isSelected && isLoaded && [styles.isSelected, fadesIn && styles.fadesIn],
                isPrevious && isLoaded && styles.isPrevious,
            )}
            aria-hidden
        >
            {hasBackdrop ? (
                <>
                    {/* Lazy, so that it is not loaded in the dark theme, which hides it */}
                    {backdrop256 && <img className={styles.tint} src={getTitleImagePath(backdrop256)} alt="" loading="lazy" />}
                    <img
                        {...imageProps}
                        className={styles.backdrop}
                        srcSet={createSrcSet({ 828: backdrop828, 1200: backdrop1200, 1920: backdrop1920, 2560: backdrop2560 })}
                        // Phones only show a part of the image
                        sizes="(min-width: 900px) max(100vw, 120vh), 400px"
                        src={getTitleImagePath(backdrop1200)}
                    />
                </>
            ) : (
                hasPoster && (
                    <>
                        <img className={styles.blurredPoster} src={getTitleImagePath(poster64)} alt="" />
                        <img
                            {...imageProps}
                            className={styles.poster}
                            srcSet={createSrcSet({ 256: poster256, 384: poster384, 640: poster640 })}
                            sizes="(min-width: 1200px) 400px, (min-width: 900px) 260px, 180px"
                            src={getTitleImagePath(poster384)}
                        />
                    </>
                )
            )}
        </div>
    );
};
