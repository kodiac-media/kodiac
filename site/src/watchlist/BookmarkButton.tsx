"use client";
import { Tooltip } from "@src/common/components/Tooltip";
import { SvgUse } from "@src/common/helpers/SvgUse";
import clsx from "clsx";
import { useState } from "react";
import { useIntl } from "react-intl";

import styles from "./BookmarkButton.module.scss";
import { updateWatchlist, useIsOnWatchlist } from "./watchlist";

interface BookmarkButtonProps {
    title: { id: string; name: string };
    /** `round` is a visible button next to others, `poster` needs a position from `className` and `--bookmark-opacity` on hover. */
    variant?: "poster" | "round";
    className?: string;
}

/** Bookmark that puts the title on the list of the viewer. Without a mouse, it only marks titles that are on it. */
export const BookmarkButton = ({ title: { id, name }, variant = "poster", className }: BookmarkButtonProps) => {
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
        <Tooltip text={label}>
            <button
                type="button"
                className={clsx(
                    styles.root,
                    variant === "round" && styles["root--round"],
                    isSaved && styles["root--saved"],
                    isSaved && isClicked && styles["root--animated"],
                    className,
                )}
                aria-label={label}
                onClick={() => {
                    setIsClicked(true);
                    updateWatchlist(id, !isSaved);
                }}
            >
                <SvgUse
                    href="/assets/icons/bookmark.svg#root"
                    width={variant === "round" ? 22 : 18}
                    height={variant === "round" ? 22 : 18}
                    className={styles.icon}
                />
            </button>
        </Tooltip>
    );
};
