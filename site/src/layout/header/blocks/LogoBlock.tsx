"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { LogoBlockData } from "@src/blocks.generated";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import type { CSSProperties } from "react";
import { useIntl } from "react-intl";

import styles from "./LogoBlock.module.scss";

/** Shows the logo of Kodiac if no image was uploaded. */
export const LogoBlock = withPreview(
    ({ data: { imagePath, aspectRatio } }: PropsWithData<LogoBlockData>) => {
        const intl = useIntl();
        const getUrl = (width: number) => `/site-images${imagePath}/${width}`;

        return (
            <Link
                href={createSitePath({ language: intl.locale, path: "/" })}
                className={styles.root}
                aria-label={intl.formatMessage({ id: "header.logo.label", defaultMessage: "To the home page" })}
            >
                {imagePath ? (
                    <img
                        className={styles.image}
                        style={{ "--aspect-ratio": aspectRatio } as CSSProperties}
                        src={getUrl(384)}
                        srcSet={`${getUrl(384)} 1x, ${getUrl(640)} 2x`}
                        alt=""
                        fetchPriority="high"
                    />
                ) : (
                    <SvgUse href="/assets/logo.svg#root" className={styles.image} style={{ "--aspect-ratio": 136 / 40 } as CSSProperties} />
                )}
            </Link>
        );
    },
    { label: "Logo" },
);
