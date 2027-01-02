import { SvgUse } from "@src/common/helpers/SvgUse";
import { createSitePath } from "@src/util/createSitePath";
import clsx from "clsx";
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
    /** Shows a button in the preview that removes the title from the row */
    onRemove?: () => void;
    /** Folds the card up before it is removed */
    isLeaving?: boolean;
}

export const LandscapeCard = ({ title, path, progress, details, preview, onRemove, isLeaving = false }: LandscapeCardProps) => {
    const intl = useIntl();
    const { ref, imageRef, position, isClosing, close, handlers } = useHoverPreview<HTMLLIElement, HTMLDivElement>({
        isEnabled: Boolean(preview) && !isLeaving,
    });
    const href = createSitePath({ language: intl.locale, path });
    const detailsHref = createSitePath({ language: intl.locale, path: `/title/${title.id}` });
    return (
        <li ref={ref} className={clsx(styles.root, position && styles["root--hasPreview"], isLeaving && styles["root--leaving"])} {...handlers}>
            <Link className={styles.link} href={href}>
                <div ref={imageRef} className={styles.artwork}>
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
                <LandscapePreview
                    title={title}
                    position={position}
                    isClosing={isClosing}
                    isLeaving={isLeaving}
                    loadedSrc={imageRef.current?.querySelector("img")?.currentSrc}
                    watchHref={href}
                    detailsHref={detailsHref}
                    onRemove={
                        onRemove &&
                        (() => {
                            close();
                            onRemove();
                        })
                    }
                >
                    {preview}
                </LandscapePreview>
            )}
        </li>
    );
};
