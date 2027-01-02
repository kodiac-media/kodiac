import { SvgUse } from "@src/common/helpers/SvgUse";
import { BookmarkButton } from "@src/watchlist/BookmarkButton";
import Link from "next/link";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIntl } from "react-intl";

import { LandscapeArtwork } from "./LandscapeArtwork";
import styles from "./LandscapePreview.module.scss";
import type { GQLRowLandscapeFragment } from "./RowCard.fragment.generated";
import type { PreviewPosition } from "./useHoverPreview";

interface LandscapePreviewProps {
    title: GQLRowLandscapeFragment;
    position: PreviewPosition;
    watchHref: string;
    detailsHref: string;
    children: ReactNode;
}

/** Larger version of a card with actions. Outside of the row, which would cut it off. The keyboard skips it, because the card leads to the same pages. */
export const LandscapePreview = ({
    title,
    position: { left, centerY, width, startScale },
    watchHref,
    detailsHref,
    children,
}: LandscapePreviewProps) => {
    const intl = useIntl();
    return createPortal(
        <div className={styles.root} style={{ left, top: centerY, "--artwork-width": `${width}px`, "--start-scale": startScale }}>
            <Link className={styles.artwork} href={watchHref} tabIndex={-1} aria-label={title.name}>
                <LandscapeArtwork title={title} sizes={`${Math.round(width)}px`} />
            </Link>
            <div className={styles.content}>
                <div className={styles.actions}>
                    <Link
                        className={styles.play}
                        href={watchHref}
                        tabIndex={-1}
                        aria-label={intl.formatMessage({ id: "landscapePreview.play", defaultMessage: "Play" })}
                    >
                        <SvgUse href="/assets/icons/play.svg#root" width={24} height={24} />
                    </Link>
                    <BookmarkButton title={title} variant="round" />
                    <Link
                        className={styles.detailsLink}
                        href={detailsHref}
                        tabIndex={-1}
                        aria-label={intl.formatMessage({ id: "landscapePreview.details", defaultMessage: "Details" })}
                    >
                        <SvgUse href="/assets/icons/chevron-down.svg#root" width={24} height={24} />
                    </Link>
                </div>
                {children}
            </div>
        </div>,
        document.body,
    );
};
