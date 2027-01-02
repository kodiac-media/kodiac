"use client";
import { Typography } from "@src/common/components/Typography";
import { useIntl } from "react-intl";

/** Heading of the page, also for the tab of the browser. Only components in the browser have the translations. */
export const WatchlistHeading = () => {
    const intl = useIntl();
    const title = intl.formatMessage({ id: "watchlist.title", defaultMessage: "My list" });
    return (
        <>
            <title>{title}</title>
            <Typography variant="headline600">{title}</Typography>
        </>
    );
};
