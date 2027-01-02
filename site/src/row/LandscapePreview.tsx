import { SvgUse } from "@src/common/helpers/SvgUse";
import { BookmarkButton } from "@src/watchlist/BookmarkButton";
import clsx from "clsx";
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
    isClosing: boolean;
    isLeaving: boolean;
    /** Image that the card already shows */
    loadedSrc?: string;
    watchHref: string;
    detailsHref: string;
    onRemove?: () => void;
    children: ReactNode;
}

/** Larger version of a card with actions. Outside of the row, which would cut it off. The keyboard skips it, because the card leads to the same pages. */
export const LandscapePreview = ({
    title,
    position: { image, left, centerY, width },
    isClosing,
    isLeaving,
    loadedSrc,
    watchHref,
    detailsHref,
    onRemove,
    children,
}: LandscapePreviewProps) => {
    const intl = useIntl();
    const removeLabel = intl.formatMessage(
        { id: "landscapePreview.remove", defaultMessage: "Reset the progress of “{name}” and remove it from this row" },
        { name: title.name },
    );
    return createPortal(
        <div
            className={clsx(styles.root, isClosing && styles["root--closing"], isLeaving && styles["root--leaving"])}
            style={{
                left: image.left,
                top: image.top,
                "--artwork-width": `${width}px`,
                "--start-scale": image.width / width,
                "--offset-x": `${left - image.left}px`,
                "--offset-y": `${centerY - image.top}px`,
            }}
        >
            <Link className={styles.artwork} href={watchHref} tabIndex={-1} aria-label={title.name}>
                <LandscapeArtwork title={title} sizes={`${Math.round(width)}px`} loadedSrc={loadedSrc} />
            </Link>
            <div className={styles.fold}>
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
                        {onRemove && (
                            <button
                                type="button"
                                className={styles.remove}
                                tabIndex={-1}
                                title={removeLabel}
                                aria-label={removeLabel}
                                onClick={onRemove}
                            >
                                <SvgUse href="/assets/icons/close.svg#root" width={22} height={22} />
                            </button>
                        )}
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
            </div>
        </div>,
        document.body,
    );
};
