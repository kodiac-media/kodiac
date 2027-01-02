import { SvgUse } from "@src/common/helpers/SvgUse";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import type { ReactNode } from "react";
import { useIntl } from "react-intl";

import { LandscapeArtwork } from "./LandscapeArtwork";
import styles from "./LandscapeCard.module.scss";
import { LandscapePreview } from "./LandscapePreview";
import type { GQLRowLandscapeFragment } from "./RowCard.fragment.generated";
import { useHoverPreview } from "./useHoverPreview";

interface LandscapeCardProps {
    title: GQLRowLandscapeFragment;
    /** Without the language */
    path: string;
    progress?: ReactNode;
    details: ReactNode;
    /** Content of the preview that a mouse opens. Only for cards whose click starts the video, because the preview also leads to the details. */
    preview?: ReactNode;
}

export const LandscapeCard = ({ title, path, progress, details, preview }: LandscapeCardProps) => {
    const intl = useIntl();
    const { ref, position, handlers } = useHoverPreview<HTMLLIElement>({ isEnabled: Boolean(preview) });
    const href = createSitePath({ language: intl.locale, path });
    const detailsHref = createSitePath({ language: intl.locale, path: `/title/${title.id}` });
    return (
        <li ref={ref} className={styles.root} {...handlers}>
            <Link className={styles.link} href={href}>
                <div className={styles.artwork}>
                    <LandscapeArtwork
                        title={title}
                        sizes="(min-width: 1600px) 18vw, (min-width: 1200px) 23vw, (min-width: 900px) 31vw, (min-width: 600px) 46vw, 70vw"
                    />
                </div>
                {/* Below the image, because the name can be anywhere in a thumbnail */}
                {progress && <div className={styles.progress}>{progress}</div>}
                <span className={styles.name}>{title.name}</span>
                <span className={styles.details}>{details}</span>
            </Link>
            {/* For fingers and the keyboard, which don't open the preview */}
            {preview && (
                <Link
                    className={styles.detailsLink}
                    href={detailsHref}
                    aria-label={intl.formatMessage({ id: "landscapeCard.detailsOf", defaultMessage: "Details of “{name}”" }, { name: title.name })}
                >
                    <SvgUse href="/assets/icons/info.svg#root" width={22} height={22} />
                </Link>
            )}
            {position && (
                <LandscapePreview title={title} position={position} watchHref={href} detailsHref={detailsHref}>
                    {preview}
                </LandscapePreview>
            )}
        </li>
    );
};
