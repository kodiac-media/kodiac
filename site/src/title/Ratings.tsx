import clsx from "clsx";
import { FormattedMessage, useIntl } from "react-intl";

import { formatRating } from "./formatRating";
import { RatingIcon } from "./RatingIcon";
import styles from "./Ratings.module.scss";
import { ratingSourceNames } from "./ratingSourceNames";
import type { GQLTitleDetailFragment } from "./TitleDetail.fragment.generated";

type RatingsProps = Pick<GQLTitleDetailFragment, "mainRating" | "ratings" | "ratingsProvider">;

export const Ratings = ({ mainRating, ratings, ratingsProvider }: RatingsProps) => {
    const intl = useIntl();

    if (ratings.length === 0) {
        return null;
    }
    return (
        <section className={styles.root} aria-label={intl.formatMessage({ id: "title.ratings", defaultMessage: "Ratings" })}>
            <dl className={styles.list}>
                {ratings.map((rating) => {
                    const { value, scale } = formatRating(intl, rating);
                    return (
                        <div key={rating.source} className={clsx(styles.rating, rating.source === mainRating?.source && styles["rating--main"])}>
                            <dt className={styles.source}>{intl.formatMessage(ratingSourceNames[rating.source])}</dt>
                            <dd className={styles.value}>
                                <RatingIcon rating={rating} height={22} className={styles.icon} />
                                <span>
                                    {value}
                                    {scale && <span className={styles.scale}> / {scale}</span>}
                                </span>
                            </dd>
                        </div>
                    );
                })}
            </dl>
            {ratingsProvider && (
                <p className={styles.provider}>
                    <FormattedMessage
                        id="title.ratingsProvider"
                        defaultMessage="Data via <link>{name}</link>"
                        values={{
                            name: ratingsProvider.name,
                            link: (chunks) => (
                                <a key="link" href={ratingsProvider.url} target="_blank" rel="noreferrer">
                                    {chunks}
                                </a>
                            ),
                        }}
                    />
                </p>
            )}
        </section>
    );
};
