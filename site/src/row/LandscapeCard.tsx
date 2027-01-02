import { SvgUse } from "@src/common/helpers/SvgUse";
import { createSrcSet, getTitleImagePath } from "@src/library/titleImage";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import type { ReactNode } from "react";
import { useIntl } from "react-intl";

import styles from "./LandscapeCard.module.scss";
import type { GQLRowLandscapeFragment } from "./RowCard.fragment.generated";

interface LandscapeCardProps {
    title: GQLRowLandscapeFragment;
    /** Without the language */
    path: string;
    /** Whether a click starts the video */
    isPlayable?: boolean;
    progress?: ReactNode;
    details: ReactNode;
}

export const LandscapeCard = ({ title: { name, backdrop384, backdrop828 }, path, isPlayable = false, progress, details }: LandscapeCardProps) => {
    const { locale } = useIntl();
    return (
        <li className={styles.root}>
            <Link className={styles.link} href={createSitePath({ language: locale, path })}>
                <div className={styles.artwork}>
                    {backdrop384 && backdrop828 ? (
                        <img
                            className={styles.image}
                            srcSet={createSrcSet({ 384: backdrop384, 828: backdrop828 })}
                            src={getTitleImagePath(backdrop384)}
                            sizes="(min-width: 1600px) 18vw, (min-width: 1200px) 23vw, (min-width: 900px) 31vw, (min-width: 600px) 46vw, 70vw"
                            alt=""
                            loading="lazy"
                            decoding="async"
                        />
                    ) : (
                        <span className={styles.placeholder} aria-hidden>
                            {name}
                        </span>
                    )}
                    {isPlayable && (
                        <span className={styles.play}>
                            <SvgUse href="/assets/icons/play.svg#root" width={28} height={28} />
                        </span>
                    )}
                    {progress && <div className={styles.progress}>{progress}</div>}
                </div>
                <span className={styles.name}>{name}</span>
                <span className={styles.details}>{details}</span>
            </Link>
        </li>
    );
};
