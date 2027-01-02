"use client";
import type { MediaBarBlockData } from "@src/blocks.generated";
import { Button } from "@src/common/components/Button";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { genreMessages } from "@src/library/genreMessages";
import { getWatchPath } from "@src/playback/itemsToWatch";
import type { GQLItemToWatchFragment } from "@src/playback/itemsToWatch.generated";
import { ItemToWatchDetails } from "@src/playback/ItemToWatchDetails";
import { PlaybackProgress } from "@src/playback/PlaybackProgress";
import { MainRating } from "@src/title/MainRating";
import { TitleLogo } from "@src/title/TitleLogo";
import { createSitePath } from "@src/util/createSitePath";
import clsx from "clsx";
import Link from "next/link";
import { FormattedMessage, useIntl } from "react-intl";

import type { GQLMediaBarTitleFragment } from "./MediaBarBlock.loader.generated";
import styles from "./MediaBarTitle.module.scss";
import { titleBadgeMessages } from "./titleBadgeMessages";

const LONG_NAME_LENGTH = 32;
const MAX_GENRES = 2;

interface MediaBarTitleProps {
    title: GQLMediaBarTitleFragment;
    /** Loaded in the browser, so it is missing at first */
    item?: GQLItemToWatchFragment;
    settings: MediaBarBlockData;
    /** Part of the page from the server */
    isInitial: boolean;
    /** Appears with an animation when the page opens */
    hasEntrance: boolean;
    /** Disappears, because another title was selected */
    isPrevious: boolean;
}

export const MediaBarTitle = ({ title, item, settings, isInitial, hasEntrance, isPrevious }: MediaBarTitleProps) => {
    const { locale } = useIntl();
    const { id, type } = title;
    const detailsPath = createSitePath({ language: locale, path: `/title/${id}` });
    // Only the item tells which episode of a series follows
    const watchPath = item || type === "movie" ? createSitePath({ language: locale, path: item ? getWatchPath(item) : `/watch/${id}` }) : detailsPath;

    return (
        <div
            className={clsx(styles.root, isPrevious ? styles.isPrevious : !isInitial && styles.fadesIn, hasEntrance && styles.hasEntrance)}
            inert={isPrevious}
        >
            <MediaBarTitleText title={title} settings={settings} isPriority={isInitial} />
            <div className={styles.buttons}>
                <Button as={Link} href={watchPath} className={styles.watchButton}>
                    <SvgUse href="/assets/icons/play.svg#root" width={20} height={20} />
                    {item?.canContinue ? (
                        <FormattedMessage id="mediaBar.continue" defaultMessage="Continue" />
                    ) : (
                        <FormattedMessage id="mediaBar.watch" defaultMessage="Watch now" />
                    )}
                </Button>
                <Button as={Link} href={detailsPath} variant="outlined">
                    <SvgUse href="/assets/icons/info.svg#root" width={20} height={20} />
                    <FormattedMessage id="mediaBar.details" defaultMessage="Details" />
                </Button>
            </div>
            <div className={styles.progress}>
                {item?.canContinue && (
                    <>
                        <p className={styles.progressText}>
                            <ItemToWatchDetails item={item} />
                        </p>
                        <PlaybackProgress state={item.state ?? undefined} />
                    </>
                )}
            </div>
        </div>
    );
};

interface MediaBarTitlePlaceholderProps extends Pick<MediaBarTitleProps, "title" | "settings"> {
    /** In advance, so that the logo appears together with the rest of the text */
    loadsLogo: boolean;
}

/** Takes up the space of a title without showing it, so that the media bar is as high as its highest title and does not move when the title changes */
export const MediaBarTitlePlaceholder = ({ title, settings, loadsLogo }: MediaBarTitlePlaceholderProps) => (
    <div className={clsx(styles.root, styles.isPlaceholder)} aria-hidden>
        <MediaBarTitleText title={title} settings={settings} hasLogoPlaceholder={!loadsLogo} />
        <div className={styles.buttons} />
        <div className={styles.progress} />
    </div>
);

interface MediaBarTitleTextProps extends Pick<MediaBarTitleProps, "title" | "settings"> {
    isPriority?: boolean;
    hasLogoPlaceholder?: boolean;
}

const MediaBarTitleText = ({ title, settings, isPriority, hasLogoPlaceholder }: MediaBarTitleTextProps) => {
    const { name, overview, mainRating, ratingsProvider, badge } = title;
    return (
        <>
            {settings.showReason && badge && (
                <p className={styles.badge}>
                    <FormattedMessage {...titleBadgeMessages[badge]} />
                </p>
            )}
            <h2 className={clsx(styles.name, name.length > LONG_NAME_LENGTH && styles.isLong)}>
                {settings.showLogo === false ? (
                    name
                ) : (
                    <TitleLogo
                        title={title}
                        className={styles.logo}
                        sizes="(min-width: 900px) 480px, 290px"
                        isPriority={isPriority}
                        isPlaceholder={hasLogoPlaceholder}
                    />
                )}
            </h2>
            {((settings.showRating && mainRating) || settings.showDetails) && (
                <div className={styles.details}>
                    {settings.showRating && mainRating && <MainRating rating={mainRating} provider={ratingsProvider} />}
                    {settings.showDetails && <Details title={title} />}
                </div>
            )}
            {settings.showOverview && overview && <p className={styles.overview}>{overview}</p>}
        </>
    );
};

const Details = ({ title: { type, year, runtimeMinutes, seasons, genres } }: { title: GQLMediaBarTitleFragment }) => {
    const intl = useIntl();
    return (
        <>
            {year && <span>{year}</span>}
            {type === "movie" && runtimeMinutes && (
                <span>
                    <FormattedMessage
                        id="mediaBar.runtime"
                        defaultMessage="{hours, plural, =0 {} other {# hr }}{minutes} min"
                        values={{ hours: Math.floor(runtimeMinutes / 60), minutes: runtimeMinutes % 60 }}
                    />
                </span>
            )}
            {type === "series" && (
                <span>
                    <FormattedMessage
                        id="title.seasonCount"
                        defaultMessage="{count, plural, one {# season} other {# seasons}}"
                        values={{ count: seasons.filter(({ number }) => number > 0).length }}
                    />
                </span>
            )}
            {genres.slice(0, MAX_GENRES).map((genre) => (
                <span key={genre}>{intl.formatMessage(genreMessages[genre])}</span>
            ))}
        </>
    );
};
