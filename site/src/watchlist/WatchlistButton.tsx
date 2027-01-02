"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import clsx from "clsx";
import { FormattedMessage, useIntl } from "react-intl";

import { updateWatchlist, useWatchlistTitleIds } from "./watchlist";
import styles from "./WatchlistButton.module.scss";

interface WatchlistButtonProps {
    title: { id: string; name: string };
    /** Only the icon, for cards */
    isCompact?: boolean;
    className?: string;
}

/** Saves a title for later or removes it again. */
export const WatchlistButton = ({ title: { id, name }, isCompact = false, className }: WatchlistButtonProps) => {
    const intl = useIntl();
    const titleIds = useWatchlistTitleIds();
    const isSaved = titleIds?.has(id) ?? false;
    return (
        <button
            type="button"
            className={clsx(styles.root, isCompact && styles["root--compact"], className)}
            // Until then, a click could do the opposite of what the viewer wants
            disabled={!titleIds}
            aria-pressed={isSaved}
            aria-label={intl.formatMessage({ id: "watchlist.button", defaultMessage: "{name} on my list" }, { name })}
            onClick={() => updateWatchlist(id, !isSaved)}
        >
            <SvgUse href={isSaved ? "/assets/icons/check.svg#root" : "/assets/icons/plus.svg#root"} width={20} height={20} />
            {!isCompact && <FormattedMessage id="watchlist.title" defaultMessage="My list" />}
        </button>
    );
};
