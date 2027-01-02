import { Tooltip } from "@src/common/components/Tooltip";
import { FormattedMessage, useIntl } from "react-intl";

import { formatRating } from "./formatRating";
import type { GQLMainRatingFragment } from "./MainRating.fragment.generated";
import styles from "./MainRating.module.scss";
import { RatingIcon } from "./RatingIcon";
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
    const providerName = rating.source === "tmdb" ? undefined : provider?.name;
    const source = providerName
        ? intl.formatMessage(
              { id: "title.ratingSource.withProvider", defaultMessage: "{source} via {provider}" },
              { source: sourceName, provider: providerName },
          )
        : sourceName;
    return (
        <Tooltip text={sourceName}>
            <span
                className={styles.root}
                role="img"
                aria-label={intl.formatMessage(
                    { id: "title.rating", defaultMessage: "Rated {value} out of {scale} on {source}" },
                    { value, scale: rating.scale, source },
                )}
            >
                <RatingIcon rating={rating} height={20} className={styles.icon} />
                {value}
                {providerName && (
                    <small className={styles.provider}>
                        <FormattedMessage id="title.rating.viaProvider" defaultMessage="via {provider}" values={{ provider: providerName }} />
                    </small>
                )}
            </span>
        </Tooltip>
    );
};
