"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import clsx from "clsx";
import { useState } from "react";
import { useIntl } from "react-intl";

import styles from "./BookmarkButton.module.scss";
import { updateWatchlist, useIsOnWatchlist } from "./watchlist";

interface BookmarkButtonProps {
    title: { id: string; name: string };
    /** Sets the position. The card sets `--bookmark-opacity` to 1 on hover. */
    className?: string;
}

/** Bookmark on a poster that puts the title on the list of the viewer. Without a mouse, it only marks titles that are on it. */
export const BookmarkButton = ({ title: { id, name }, className }: BookmarkButtonProps) => {
    const intl = useIntl();
    const isSaved = useIsOnWatchlist(id);
    const [isClicked, setIsClicked] = useState(false);
    // Until then, a click could do the opposite of what the viewer wants
    if (isSaved === undefined) {
        return null;
    }
    const label = isSaved
        ? intl.formatMessage({ id: "watchlist.remove", defaultMessage: "Remove “{name}” from my list" }, { name })
        : intl.formatMessage({ id: "watchlist.add", defaultMessage: "Add “{name}” to my list" }, { name });
    return (
        <button
            type="button"
            className={clsx(styles.root, isSaved && styles["root--saved"], isSaved && isClicked && styles["root--animated"], className)}
            title={label}
            aria-label={label}
            onClick={() => {
                setIsClicked(true);
                updateWatchlist(id, !isSaved);
            }}
        >
            <SvgUse href="/assets/icons/bookmark.svg#root" width={18} height={18} className={styles.icon} />
        </button>
    );
};
