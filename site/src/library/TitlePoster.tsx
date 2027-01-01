import clsx from "clsx";

import { createSrcSet, getTitleImagePath } from "./titleImage";
import styles from "./TitlePoster.module.scss";

interface TitlePosterProps {
    name: string;
    posterSmall: string | null;
    posterLarge: string | null;
    sizes: string;
    isPriority?: boolean;
    className?: string;
}

/** The poster of a title, or its name if there is no poster. */
export const TitlePoster = ({ name, posterSmall, posterLarge, sizes, isPriority = false, className }: TitlePosterProps) => (
    <div className={clsx(styles.root, className)}>
        {posterSmall && posterLarge ? (
            // The API scales the images, so `next/image` is not needed

            <img
                className={styles.image}
                srcSet={createSrcSet({ 256: posterSmall, 384: posterLarge })}
                src={getTitleImagePath(posterLarge)}
                sizes={sizes}
                alt=""
                loading={isPriority ? "eager" : "lazy"}
                fetchPriority={isPriority ? "high" : undefined}
                decoding="async"
            />
        ) : (
            <span className={styles.name} aria-hidden>
                {name}
            </span>
        )}
    </div>
);
