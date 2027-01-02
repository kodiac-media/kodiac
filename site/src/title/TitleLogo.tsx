"use client";
import { createSrcSet, getTitleImagePath } from "@src/library/titleImage";
import clsx from "clsx";
import { type CSSProperties, useState } from "react";

import { isWhiteLogo } from "./isWhiteLogo";
import type { GQLTitleLogoFragment } from "./TitleLogo.fragment.generated";
import styles from "./TitleLogo.module.scss";

interface TitleLogoProps {
    title: GQLTitleLogoFragment;
    /** Sets the largest size with `--max-width` and `--max-height` */
    className: string;
    sizes: string;
    isPriority?: boolean;
}

/** Shows the name of the title as its logo, or as text if it has none. The light theme inverts white logos and leaves all others unchanged. */
export const TitleLogo = ({ title: { name, logo }, className, sizes, isPriority = false }: TitleLogoProps) => {
    const [isWhite, setIsWhite] = useState<boolean>();

    // The browser can finish loading the image before React listens to `onLoad`
    const checkLoadedImage = (image: HTMLImageElement | null) => {
        if (image?.complete && isWhite === undefined) {
            setIsWhite(isWhiteLogo(image));
        }
    };

    return logo ? (
        <img
            ref={checkLoadedImage}
            className={clsx(styles.root, className, isWhite && styles.isWhite, isWhite === undefined && styles.isPending)}
            style={{ "--aspect-ratio": logo.aspectRatio } as CSSProperties}
            srcSet={createSrcSet({ 384: logo.small, 640: logo.medium, 1080: logo.large })}
            sizes={sizes}
            src={getTitleImagePath(logo.medium)}
            alt={name}
            fetchPriority={isPriority ? "high" : undefined}
            onLoad={({ currentTarget }) => setIsWhite(isWhiteLogo(currentTarget))}
            onError={() => setIsWhite(false)}
        />
    ) : (
        name
    );
};
