import { createSrcSet, getTitleImagePath } from "@src/library/titleImage";
import { TitleLogo } from "@src/title/TitleLogo";

import styles from "./LandscapeArtwork.module.scss";
import type { GQLRowLandscapeFragment } from "./RowCard.fragment.generated";

interface LandscapeArtworkProps {
    title: GQLRowLandscapeFragment;
    sizes: string;
    /** Shown until the image is loaded. Only for artwork that is visible immediately. */
    loadedSrc?: string;
}

/** Shows the thumbnail, or the background with the logo if there is none. Needs `--artwork-width`. */
export const LandscapeArtwork = ({ title, sizes, loadedSrc }: LandscapeArtworkProps) => {
    const { name, thumbnail, backdropSmall, backdropLarge, logo } = title;
    const image = thumbnail ?? (backdropSmall && backdropLarge ? { small: backdropSmall, large: backdropLarge } : null);
    return (
        <div className={styles.root} style={loadedSrc ? { backgroundImage: `url("${loadedSrc}")` } : undefined}>
            {image ? (
                <img
                    className={styles.image}
                    srcSet={createSrcSet({ 384: image.small, 828: image.large })}
                    src={getTitleImagePath(image.small)}
                    sizes={sizes}
                    alt=""
                    loading={loadedSrc ? "eager" : "lazy"}
                    decoding="async"
                />
            ) : (
                <span className={styles.placeholder} aria-hidden>
                    {name}
                </span>
            )}
            {/* A thumbnail already contains the name */}
            {image && !thumbnail && logo && (
                <div className={styles.logoArea} aria-hidden>
                    <TitleLogo title={title} className={styles.logo} sizes="(min-width: 600px) 240px, 40vw" isLazy={!loadedSrc} />
                </div>
            )}
        </div>
    );
};
