import { SvgUse } from "@src/common/helpers/SvgUse";
import { useIntl } from "react-intl";

import { formatRating } from "./formatRating";
import type { GQLMainRatingFragment } from "./MainRating.fragment.generated";
import styles from "./MainRating.module.scss";
import { ratingSourceNames } from "./ratingSourceNames";

type MainRatingProps = {
    rating: NonNullable<GQLMainRatingFragment["mainRating"]>;
    provider: GQLMainRatingFragment["ratingsProvider"];
};

/** Shows one rating with its source */
export const MainRating = ({ rating, provider }: MainRatingProps) => {
    const intl = useIntl();
    const { value } = formatRating(intl, rating);
    const sourceName = intl.formatMessage(ratingSourceNames[rating.source]);
    // The provider must be named next to its ratings, and the one of TMDB is not from it
    const source =
        provider && rating.source !== "tmdb"
            ? intl.formatMessage(
                  { id: "title.ratingSource.withProvider", defaultMessage: "{source} via {provider}" },
                  { source: sourceName, provider: provider.name },
              )
            : sourceName;
    return (
        <span
            className={styles.root}
            role="img"
            aria-label={intl.formatMessage(
                { id: "title.rating", defaultMessage: "Rated {value} out of {scale} on {source}" },
                { value, scale: rating.scale, source },
            )}
        >
            <SvgUse href="/assets/icons/star.svg#root" width={16} height={16} className={styles.star} />
            {value}
            <small className={styles.source}>{source}</small>
        </span>
    );
};
