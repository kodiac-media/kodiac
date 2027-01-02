import { genreMessages } from "@src/library/genreMessages";
import { TitlePoster } from "@src/library/TitlePoster";
import { WatchedBadge } from "@src/playback/PlaybackProgress";
import type { PlaybackState } from "@src/playback/playbackStates";
import { MainRating } from "@src/title/MainRating";
import { createSitePath } from "@src/util/createSitePath";
import { BookmarkButton } from "@src/watchlist/BookmarkButton";
import clsx from "clsx";
import Link from "next/link";
import { useIntl } from "react-intl";

import styles from "./PosterCard.module.scss";
import type { GQLRowPosterFragment } from "./RowCard.fragment.generated";

const MAX_GENRES = 2;

interface PosterCardProps {
    title: GQLRowPosterFragment;
    state?: PlaybackState;
    /** Large number next to the poster */
    rank?: number;
}

export const PosterCard = ({ title, state, rank }: PosterCardProps) => {
    const intl = useIntl();
    const { id, name, year, genres, mainRating, ratingsProvider, posterSmall, posterLarge } = title;
    return (
        <li className={clsx(styles.root, rank !== undefined && rank >= 10 && styles["root--wideRank"])}>
            {rank !== undefined && (
                // Only SVG can draw the outline with round corners. With `-webkit-text-stroke`, sharp ones get spikes.
                <svg className={styles.rank} aria-hidden>
                    <text x="100%" y="100%" dy="-0.04em" textAnchor="end">
                        {rank}
                    </text>
                </svg>
            )}
            <div className={styles.card}>
                <Link className={styles.link} href={createSitePath({ language: intl.locale, path: `/title/${id}` })}>
                    <div className={styles.artwork}>
                        <TitlePoster
                            className={styles.poster}
                            name={name}
                            posterSmall={posterSmall}
                            posterLarge={posterLarge}
                            sizes="(min-width: 1900px) 10vw, (min-width: 1200px) 13vw, (min-width: 900px) 18vw, (min-width: 600px) 23vw, 30vw"
                        />
                        {mainRating && (
                            <span className={styles.rating}>
                                <MainRating rating={mainRating} provider={ratingsProvider} />
                            </span>
                        )}
                        {genres.length > 0 && (
                            <span className={styles.genres} aria-hidden>
                                {genres
                                    .slice(0, MAX_GENRES)
                                    .map((genre) => intl.formatMessage(genreMessages[genre]))
                                    .join(" · ")}
                            </span>
                        )}
                    </div>
                    <span className={styles.name}>{name}</span>
                    <span className={styles.details}>
                        {year}
                        <WatchedBadge state={state} />
                    </span>
                </Link>
                {/* A link must not contain a button, so it lies on top and moves with the poster */}
                <div className={styles.overlay}>
                    <BookmarkButton title={title} className={styles.bookmark} />
                </div>
            </div>
        </li>
    );
};
