import { createSrcSet, getTitleImagePath } from "@src/library/titleImage";
import clsx from "clsx";
import type { CSSProperties } from "react";

import type { GQLTitleLogoFragment } from "./TitleLogo.fragment.generated";
import styles from "./TitleLogo.module.scss";

interface TitleLogoProps {
    title: GQLTitleLogoFragment;
    /** Sets the largest size with `--max-width` and `--max-height` */
    className: string;
    sizes: string;
    isPriority?: boolean;
    isLazy?: boolean;
}

/** Shows the name of the title as its logo, or as text if it has none. */
export const TitleLogo = ({ title: { name, logo }, className, sizes, isPriority = false, isLazy = false }: TitleLogoProps) =>
    logo ? (
        <img
            className={clsx(styles.root, className)}
            style={{ "--aspect-ratio": logo.aspectRatio } as CSSProperties}
            srcSet={createSrcSet({ 384: logo.small, 640: logo.medium, 1080: logo.large })}
            sizes={sizes}
            src={getTitleImagePath(logo.medium)}
            alt={name}
            fetchPriority={isPriority ? "high" : undefined}
            loading={isLazy ? "lazy" : undefined}
        />
    ) : (
        name
    );
