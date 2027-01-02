"use client";
import { gql } from "@dextinity/site-nextjs";
import { Typography } from "@src/common/components/Typography";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { TitleGrid } from "@src/library/TitleGrid";
import { discoveryCard } from "@src/row/posterCardSettings";
import { rowPosterFragment } from "@src/row/RowCard.fragment";
import { usePersonalRow } from "@src/row/usePersonalRow";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { FormattedMessage } from "react-intl";

import { waitForWatchlistUpdates } from "./watchlist";
import type { GQLWatchlistTitlesQuery, GQLWatchlistTitlesQueryVariables } from "./WatchlistTitles.generated";

const graphQLFetch = createGraphQLFetch();

async function fetchWatchlistTitles(language: string) {
    await waitForWatchlistUpdates();
    const { watchlist } = await graphQLFetch<GQLWatchlistTitlesQuery, GQLWatchlistTitlesQueryVariables>(
        gql`
            query WatchlistTitles($language: Language!) {
                watchlist {
                    ...RowPoster
                }
            }
            ${rowPosterFragment}
        `,
        { language: getContentLanguage(language) },
    );
    return watchlist;
}

/** All titles on the list of the viewer. A removed title stays until the next visit, so that a click by mistake can be undone. */
export const WatchlistTitles = () => {
    const titles = usePersonalRow(fetchWatchlistTitles);
    if (titles === undefined) {
        return null;
    }
    if (titles === null) {
        return (
            <Typography role="alert">
                <FormattedMessage id="watchlist.error" defaultMessage="The list could not be loaded." />
            </Typography>
        );
    }
    if (titles.length === 0) {
        return (
            <Typography>
                <FormattedMessage id="watchlist.empty" defaultMessage="Nothing saved yet. The bookmark on a movie or series adds it to this list." />
            </Typography>
        );
    }
    return <TitleGrid titles={titles} card={discoveryCard} />;
};
