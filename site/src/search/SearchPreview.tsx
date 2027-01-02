import { genreMessages } from "@src/library/genreMessages";
import { createSrcSet, getTitleImagePath } from "@src/library/titleImage";
import { MainRating } from "@src/title/MainRating";
import { TitleLogo } from "@src/title/TitleLogo";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./SearchPreview.module.scss";
import type { GQLSearchResultFragment } from "./SearchResult.fragment.generated";

const MAX_GENRES = 2;

/** Only for the eyes, because screen readers already read the selected result. */
export const SearchPreview = ({ title }: { title: GQLSearchResultFragment }) => {
    const intl = useIntl();
    const { type, year, genres, runtimeMinutes, overview, mainRating, ratingsProvider, backdrop384, backdrop828 } = title;
    return (
        <div className={styles.root} aria-hidden>
            {backdrop384 && backdrop828 && (
                <img
                    className={styles.image}
                    srcSet={createSrcSet({ 384: backdrop384, 828: backdrop828 })}
                    sizes="420px"
                    src={getTitleImagePath(backdrop828)}
                    alt=""
                    decoding="async"
                />
            )}
            <div className={styles.text}>
                <p className={styles.name}>
                    <TitleLogo title={title} className={styles.logo} sizes="240px" />
                </p>
                <p className={styles.details}>
                    {mainRating && <MainRating rating={mainRating} provider={ratingsProvider} />}
                    {year && <span>{year}</span>}
                    {type === "movie" && runtimeMinutes && (
                        <span>
                            <FormattedMessage id="title.runtime" defaultMessage="{minutes} min" values={{ minutes: runtimeMinutes }} />
                        </span>
                    )}
                    {genres.slice(0, MAX_GENRES).map((genre) => (
                        <span key={genre}>{intl.formatMessage(genreMessages[genre])}</span>
                    ))}
                </p>
                {overview && <p className={styles.overview}>{overview}</p>}
            </div>
        </div>
    );
};
