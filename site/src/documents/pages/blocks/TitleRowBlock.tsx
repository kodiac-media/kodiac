"use client";
import { PreviewSkeleton, type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { PosterCardBlockData, TitleRowBlockData } from "@src/blocks.generated";
import { ShowAllLink } from "@src/library/ShowAllLink";
import { getWatchPath } from "@src/playback/itemsToWatch";
import { ItemToWatchDetails } from "@src/playback/ItemToWatchDetails";
import { PlaybackProgress } from "@src/playback/PlaybackProgress";
import { reloadPlaybackStates, resetPlaybackProgress, usePlaybackVersion } from "@src/playback/playbackStates";
import { usePlaybackStates } from "@src/playback/usePlaybackStates";
import { ContinueWatchingPreview } from "@src/row/ContinueWatchingPreview";
import { LandscapeCard } from "@src/row/LandscapeCard";
import { fetchContinueWatching, fetchRecommendation, fetchWatchlistRow } from "@src/row/personalRows";
import { PosterCard } from "@src/row/PosterCard";
import { discoveryCard } from "@src/row/posterCardSettings";
import { Row } from "@src/row/Row";
import type { GQLRowPosterFragment } from "@src/row/RowCard.fragment.generated";
import { RowPlaceholder } from "@src/row/RowPlaceholder";
import { useAnimatedRow } from "@src/row/useAnimatedRow";
import { usePersonalRow } from "@src/row/usePersonalRow";
import { useWatchlistVersion } from "@src/watchlist/watchlist";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";

import type { LoadedTitleRow } from "./TitleRowBlock.loader";
import styles from "./TitleRowBlock.module.scss";
import { TitleRowHeading } from "./TitleRowHeading";

/** Always the same array, because a new one counts as a change */
const NO_TITLES: never[] = [];

/** As long as a card folds up, see `LandscapeCard.module.scss` */
const LEAVE_DURATION_MS = 350;

type TitleRowProps = PropsWithData<TitleRowBlockData & { loaded: LoadedTitleRow }>;

const TitleRow = ({ data, containerRef }: TitleRowProps & { containerRef: RefObject<HTMLElement | null> }) => {
    switch (data.content) {
        case "continueWatching":
            return <ContinueWatchingRow data={data} containerRef={containerRef} />;
        case "watchlist":
            return <WatchlistRow data={data} containerRef={containerRef} />;
        case "recommendation":
            return <RecommendationRow data={data} />;
        case "upcomingEpisodes":
            return <UpcomingEpisodesRow data={data} />;
        default:
            return <TitlesRow data={data} />;
    }
};

export const TitleRowBlock = withPreview(
    ({ data }: TitleRowProps) => {
        const ref = useRef<HTMLDivElement>(null);
        return (
            <div ref={ref} className={styles.root} style={data.spaceBelow && { marginBottom: `var(--spacing-${data.spaceBelow})` }}>
                <TitleRow data={data} containerRef={ref} />
            </div>
        );
    },
    { label: "Title row" },
);

/** Empty rows are hidden. Only the preview in the admin shows a placeholder. */
const HiddenIfEmpty = ({ hasContent, children }: { hasContent: boolean; children: ReactNode }) => {
    const intl = useIntl();
    return (
        <PreviewSkeleton
            hasContent={hasContent}
            title={intl.formatMessage({ id: "titleRow.empty", defaultMessage: "No title to show" })}
            height={200}
        >
            {hasContent && children}
        </PreviewSkeleton>
    );
};

interface PosterCardsProps {
    titles: GQLRowPosterFragment[];
    showRanks?: boolean;
    settings?: PosterCardBlockData;
}

const PosterCards = ({ titles, showRanks = false, settings = discoveryCard }: PosterCardsProps) => {
    const states = usePlaybackStates(titles.filter(({ type }) => type === "movie").map(({ id }) => id));
    return titles.map((title, index) => (
        <PosterCard key={title.id} title={title} state={states.get(title.id)} rank={showRanks ? index + 1 : undefined} settings={settings} />
    ));
};

const TitlesRow = ({ data }: TitleRowProps) => {
    const { selection, showRanks, loaded } = data;
    return (
        <HiddenIfEmpty hasContent={loaded.titles.length > 0}>
            <Row
                heading={<TitleRowHeading data={data} />}
                // Other selections have no page that shows the same titles
                link={
                    selection.libraryId &&
                    selection.source !== "manual" &&
                    !selection.genre &&
                    !selection.kind && <ShowAllLink path={`/library/${selection.libraryId}`} />
                }
            >
                <PosterCards titles={loaded.titles} showRanks={showRanks} settings={data.card} />
            </Row>
        </HiddenIfEmpty>
    );
};

const ContinueWatchingRow = ({ data, containerRef }: TitleRowProps & { containerRef: RefObject<HTMLElement | null> }) => {
    const loadedItems = usePersonalRow(fetchContinueWatching, usePlaybackVersion());
    const items = useAnimatedRow(containerRef, loadedItems === null ? NO_TITLES : loadedItems);
    const [leavingIds, setLeavingIds] = useState<string[]>([]);

    const handleRemove = async (titleId: string) => {
        setLeavingIds((ids) => [...ids, titleId]);
        try {
            await Promise.all([resetPlaybackProgress(titleId), new Promise((resolve) => setTimeout(resolve, LEAVE_DURATION_MS))]);
            reloadPlaybackStates();
        } catch (error) {
            console.error(error);
            setLeavingIds((ids) => ids.filter((id) => id !== titleId));
        }
    };

    if (items === undefined) {
        return <RowPlaceholder isLandscape />;
    }
    return (
        <HiddenIfEmpty hasContent={items.length > 0}>
            <Row isLandscape heading={<TitleRowHeading data={data} />}>
                {items.map((item) => (
                    <LandscapeCard
                        key={item.title.id}
                        title={item.title}
                        path={getWatchPath(item)}
                        progress={<PlaybackProgress state={item.state ?? undefined} />}
                        details={<ItemToWatchDetails item={item} />}
                        preview={<ContinueWatchingPreview item={item} />}
                        onRemove={() => void handleRemove(item.title.id)}
                        isLeaving={leavingIds.includes(item.title.id)}
                    />
                ))}
            </Row>
        </HiddenIfEmpty>
    );
};

const WatchlistRow = ({ data, containerRef }: TitleRowProps & { containerRef: RefObject<HTMLElement | null> }) => {
    const loadedTitles = usePersonalRow(fetchWatchlistRow, useWatchlistVersion());
    const titles = useAnimatedRow(containerRef, loadedTitles === null ? NO_TITLES : loadedTitles);
    if (titles === undefined) {
        return <RowPlaceholder />;
    }
    return (
        <HiddenIfEmpty hasContent={titles.length > 0}>
            <Row heading={<TitleRowHeading data={data} />} link={<ShowAllLink path="/watchlist" />}>
                <PosterCards titles={titles} settings={data.card} />
            </Row>
        </HiddenIfEmpty>
    );
};

const RecommendationRow = ({ data }: TitleRowProps) => {
    const recommendation = usePersonalRow(fetchRecommendation);
    if (recommendation === undefined) {
        return <RowPlaceholder />;
    }
    return (
        <HiddenIfEmpty hasContent={Boolean(recommendation?.titles.length)}>
            <Row heading={<TitleRowHeading data={data} watchedTitle={recommendation?.basedOn.name} />}>
                <PosterCards titles={recommendation?.titles ?? []} settings={data.card} />
            </Row>
        </HiddenIfEmpty>
    );
};

const UpcomingEpisodesRow = ({ data }: TitleRowProps) => (
    <HiddenIfEmpty hasContent={data.loaded.upcomingEpisodes.length > 0}>
        <Row isLandscape heading={<TitleRowHeading data={data} />}>
            {data.loaded.upcomingEpisodes.map(({ title, episode }) => (
                <LandscapeCard
                    key={episode.id}
                    title={title}
                    path={`/title/${title.id}`}
                    details={
                        <>
                            <span>
                                <FormattedMessage
                                    id="itemToWatch.episode"
                                    defaultMessage="Season {season}, episode {episode}"
                                    values={{ season: episode.season.number, episode: episode.number }}
                                />
                            </span>
                            {episode.airDate && (
                                // The date has no time, so it must not change with the time zone
                                <span>
                                    <FormattedDate value={episode.airDate} timeZone="UTC" weekday="short" day="numeric" month="short" />
                                </span>
                            )}
                        </>
                    }
                />
            ))}
        </Row>
    </HiddenIfEmpty>
);
