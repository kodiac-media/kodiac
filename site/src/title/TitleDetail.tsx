"use client";
import { Typography } from "@src/common/components/Typography";
import { PageLayout } from "@src/layout/PageLayout";
import { getTitleImagePath } from "@src/library/titleImage";
import { TitlePoster } from "@src/library/TitlePoster";
import { usePlaybackStates } from "@src/playback/usePlaybackStates";
import { createSitePath } from "@src/util/createSitePath";
import { WatchlistButton } from "@src/watchlist/WatchlistButton";
import Link from "next/link";
import { FormattedMessage, useIntl } from "react-intl";

import { EditionActions } from "./EditionActions";
import { FileFacts } from "./FileFacts";
import { MovieActions } from "./MovieActions";
import { Ratings } from "./Ratings";
import { SeasonList } from "./SeasonList";
import { SeriesActions } from "./SeriesActions";
import type { GQLTitleDetailFragment } from "./TitleDetail.fragment.generated";
import styles from "./TitleDetail.module.scss";
import { TitleLogo } from "./TitleLogo";
import { TotalRuntime } from "./TotalRuntime";

export const TitleDetail = ({ title }: { title: GQLTitleDetailFragment }) => {
    const { locale } = useIntl();
    const {
        id,
        type,
        name,
        overview,
        year,
        runtimeMinutes,
        posterSmall,
        posterLarge,
        library,
        seasons,
        editions,
        fileSummary,
        mainRating,
        ratings,
        ratingsProvider,
    } = title;
    const isMovie = type === "movie";
    // Specials have the number 0
    const regularSeasons = seasons.filter(({ number }) => number > 0);
    const episodeCount = regularSeasons.reduce((sum, season) => sum + season.episodeCount, 0);
    const states = usePlaybackStates(isMovie ? [id] : seasons.flatMap(({ episodes }) => episodes.map((episode) => episode.id)));
    const watchlistButton = <WatchlistButton titleId={id} />;

    return (
        <PageLayout grid>
            {/* Lazy, so that it is not loaded in the dark theme, which hides it */}
            {posterSmall && <img className={styles.tint} src={getTitleImagePath(posterSmall)} alt="" loading="lazy" />}
            <div className={styles.root}>
                <TitlePoster
                    className={styles.poster}
                    name={name}
                    posterSmall={posterSmall}
                    posterLarge={posterLarge}
                    sizes="(min-width: 900px) 300px, 40vw"
                    isPriority
                />
                <div className={styles.content}>
                    <Link className={styles.library} href={createSitePath({ language: locale, path: `/library/${library.id}` })}>
                        {library.name}
                    </Link>
                    <Typography variant="headline600" className={styles.name}>
                        <TitleLogo title={title} className={styles.logo} sizes="(min-width: 600px) 400px, 260px" isPriority />
                    </Typography>
                    <Typography className={styles.details}>
                        {year && <span>{year}</span>}
                        {isMovie && runtimeMinutes && (
                            <span>
                                <FormattedMessage id="title.runtime" defaultMessage="{minutes} min" values={{ minutes: runtimeMinutes }} />
                            </span>
                        )}
                        {!isMovie && (
                            <span>
                                <FormattedMessage
                                    id="title.seasonCount"
                                    defaultMessage="{count, plural, one {# season} other {# seasons}}"
                                    values={{ count: regularSeasons.length }}
                                />
                            </span>
                        )}
                        {!isMovie && episodeCount > 0 && (
                            <span>
                                <FormattedMessage
                                    id="title.episodeCount"
                                    defaultMessage="{count, plural, one {# episode} other {# episodes}}"
                                    values={{ count: episodeCount }}
                                />
                            </span>
                        )}
                        {!isMovie && <TotalRuntime episodes={regularSeasons.flatMap(({ episodes }) => episodes)} />}
                    </Typography>
                    <Ratings mainRating={mainRating} ratings={ratings} ratingsProvider={ratingsProvider} />
                    <div className={styles.actions}>
                        {!isMovie && (
                            <SeriesActions title={title} states={states}>
                                {watchlistButton}
                            </SeriesActions>
                        )}
                        {isMovie &&
                            (editions.length > 1 ? (
                                <EditionActions id={id} editions={editions}>
                                    {watchlistButton}
                                </EditionActions>
                            ) : (
                                <MovieActions id={id} state={states.get(id)}>
                                    {watchlistButton}
                                </MovieActions>
                            ))}
                    </div>
                    {overview && <Typography className={styles.overview}>{overview}</Typography>}
                    {!isMovie && <FileFacts summary={fileSummary} />}
                </div>
                {!isMovie && <SeasonList className={styles.seasons} seasons={seasons} states={states} />}
            </div>
        </PageLayout>
    );
};
