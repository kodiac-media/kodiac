"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { DamImageBlockData, PixelImageBlockData, SvgImageBlockData } from "@src/blocks.generated";
import { DamImageBlock } from "@src/common/blocks/DamImageBlock";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import { useIntl } from "react-intl";

import styles from "./LogoBlock.module.scss";

/** Shows the logo of Kodiac if no image is chosen. */
export const LogoBlock = withPreview(
    ({ data }: PropsWithData<DamImageBlockData>) => {
        const intl = useIntl();
        const hasImage = Boolean((data.block?.props as PixelImageBlockData | SvgImageBlockData | undefined)?.damFile);

        return (
            <Link
                href={createSitePath({ language: intl.locale, path: "/" })}
                className={styles.root}
                aria-label={intl.formatMessage({ id: "header.logo.label", defaultMessage: "To the home page" })}
            >
                {hasImage ? (
                    <DamImageBlock data={data} aspectRatio="inherit" sizes="320px" priority />
                ) : (
                    <img src="/assets/logo-dark.svg" alt="" width={136} height={40} />
                )}
            </Link>
        );
    },
    { label: "Logo" },
);
