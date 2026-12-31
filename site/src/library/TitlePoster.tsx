import clsx from "clsx";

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
                srcSet={`${getSitePath(posterSmall)} 256w, ${getSitePath(posterLarge)} 384w`}
                src={getSitePath(posterLarge)}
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

/** The URL of the API requires a login in the admin. The site passes images on, see `titleImagesRewrite.ts`. */
function getSitePath(url: string): string {
    return url.slice(url.indexOf("/title-images/"));
}
