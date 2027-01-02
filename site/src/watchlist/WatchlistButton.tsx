"use client";
import { Button } from "@src/common/components/Button";
import { SvgUse } from "@src/common/helpers/SvgUse";
import clsx from "clsx";
import { FormattedMessage } from "react-intl";

import { updateWatchlist, useIsOnWatchlist } from "./watchlist";
import styles from "./WatchlistButton.module.scss";

/** Puts a title on the list of the viewer or removes it again. */
export const WatchlistButton = ({ titleId }: { titleId: string }) => {
    const isSaved = useIsOnWatchlist(titleId);
    return (
        <Button
            type="button"
            variant="outlined"
            // Until it is loaded, a click could do the opposite of what the viewer wants
            disabled={isSaved === undefined}
            aria-pressed={isSaved ?? false}
            onClick={() => updateWatchlist(titleId, !isSaved)}
        >
            <SvgUse href="/assets/icons/bookmark.svg#root" width={20} height={20} className={clsx(styles.icon, isSaved && styles["icon--saved"])} />
            {isSaved ? (
                <FormattedMessage id="watchlist.saved" defaultMessage="Saved" />
            ) : (
                <FormattedMessage id="watchlist.save" defaultMessage="Save" />
            )}
        </Button>
    );
};
