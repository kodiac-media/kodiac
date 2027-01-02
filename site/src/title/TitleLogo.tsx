"use client";
import { createSrcSet, getTitleImagePath } from "@src/library/titleImage";
import clsx from "clsx";
import { type CSSProperties, useState } from "react";

import { getLogoKind, type LogoKind } from "./getLogoKind";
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

/** Shows the name of the title as its logo, or as text if it has none. White words become black in the light theme, black logos white in the dark one. */
export const TitleLogo = ({ title: { name, logo }, className, sizes, isPriority = false, isLazy = false }: TitleLogoProps) => {
    const [kind, setKind] = useState<LogoKind>();

    // The browser can finish loading the image before React listens to `onLoad`
    const checkLoadedImage = (image: HTMLImageElement | null) => {
        if (image?.complete && kind === undefined) {
            setKind(getLogoKind(image));
        }
    };

    return logo ? (
        <img
            ref={checkLoadedImage}
            className={clsx(styles.root, className, kind && kind !== "readable" && styles[`root--${kind}`], kind === undefined && styles.isPending)}
            style={{ "--aspect-ratio": logo.aspectRatio } as CSSProperties}
            srcSet={createSrcSet({ 384: logo.small, 640: logo.medium, 1080: logo.large })}
            sizes={sizes}
            src={getTitleImagePath(logo.medium)}
            alt={name}
            fetchPriority={isPriority ? "high" : undefined}
            loading={isLazy ? "lazy" : undefined}
            onLoad={({ currentTarget }) => setKind(getLogoKind(currentTarget))}
            onError={() => setKind("readable")}
        />
    ) : (
        name
    );
};
