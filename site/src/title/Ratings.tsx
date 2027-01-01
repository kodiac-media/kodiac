import type { GQLRatingSource } from "@src/graphql.generated";
import clsx from "clsx";
import { defineMessages, FormattedMessage, type MessageDescriptor, useIntl } from "react-intl";

import { formatRating } from "./formatRating";
import styles from "./Ratings.module.scss";
import type { GQLTitleDetailFragment } from "./TitleDetail.fragment.generated";

const sourceNames: Record<GQLRatingSource, MessageDescriptor> = defineMessages({
    imdb: { id: "title.ratingSource.imdb", defaultMessage: "IMDb" },
    rottenTomatoes: { id: "title.ratingSource.rottenTomatoes", defaultMessage: "Rotten Tomatoes" },
    rottenTomatoesAudience: { id: "title.ratingSource.rottenTomatoesAudience", defaultMessage: "Rotten Tomatoes (audience)" },
    metacritic: { id: "title.ratingSource.metacritic", defaultMessage: "Metacritic" },
    letterboxd: { id: "title.ratingSource.letterboxd", defaultMessage: "Letterboxd" },
    trakt: { id: "title.ratingSource.trakt", defaultMessage: "Trakt" },
    myAnimeList: { id: "title.ratingSource.myAnimeList", defaultMessage: "MyAnimeList" },
    tmdb: { id: "title.ratingSource.tmdb", defaultMessage: "TMDB" },
});

type RatingsProps = Pick<GQLTitleDetailFragment, "mainRating" | "ratings" | "ratingsProvider">;

/** Only shows names, because most sources don't allow others to use their logos. */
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
                            <dt className={styles.source}>{intl.formatMessage(sourceNames[rating.source])}</dt>
                            <dd className={styles.value}>
                                {value}
                                {scale && <span className={styles.scale}> / {scale}</span>}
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
