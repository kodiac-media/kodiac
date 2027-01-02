"use client";
import { PreviewSkeleton, type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { TitleRowBlockData } from "@src/blocks.generated";
import { ShowAllLink } from "@src/library/ShowAllLink";
import { getWatchPath } from "@src/playback/itemsToWatch";
import { ItemToWatchDetails } from "@src/playback/ItemToWatchDetails";
import { PlaybackProgress } from "@src/playback/PlaybackProgress";
import { usePlaybackStates } from "@src/playback/usePlaybackStates";
import { LandscapeCard } from "@src/row/LandscapeCard";
import { fetchContinueWatching, fetchRecommendation, fetchWatchlist } from "@src/row/personalRows";
import { PosterCard } from "@src/row/PosterCard";
import { Row } from "@src/row/Row";
import type { GQLRowPosterFragment } from "@src/row/RowCard.fragment.generated";
import { RowSkeleton } from "@src/row/RowSkeleton";
import { usePersonalRow } from "@src/row/usePersonalRow";
import { useWatchlistTitleIds } from "@src/watchlist/watchlist";
import type { ReactNode } from "react";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";

import type { LoadedTitleRow } from "./TitleRowBlock.loader";
import { TitleRowHeading } from "./TitleRowHeading";

type TitleRowProps = PropsWithData<TitleRowBlockData & { loaded: LoadedTitleRow }>;

export const TitleRowBlock = withPreview(
    ({ data }: TitleRowProps) => {
        switch (data.content) {
            case "continueWatching":
                return <ContinueWatchingRow data={data} />;
            case "watchlist":
                return <WatchlistRow data={data} />;
            case "recommendation":
                return <RecommendationRow data={data} />;
            case "upcomingEpisodes":
                return <UpcomingEpisodesRow data={data} />;
            default:
                return <TitlesRow data={data} />;
        }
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

const PosterCards = ({ titles, showRanks = false }: { titles: GQLRowPosterFragment[]; showRanks?: boolean }) => {
    const states = usePlaybackStates(titles.filter(({ type }) => type === "movie").map(({ id }) => id));
    return titles.map((title, index) => (
        <PosterCard key={title.id} title={title} state={states.get(title.id)} rank={showRanks ? index + 1 : undefined} />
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
                    !selection.kind && <ShowAllLink id={selection.libraryId} />
                }
            >
                <PosterCards titles={loaded.titles} showRanks={showRanks} />
            </Row>
        </HiddenIfEmpty>
    );
};

const ContinueWatchingRow = ({ data }: TitleRowProps) => {
    const items = usePersonalRow(fetchContinueWatching);
    if (items === undefined) {
        return <RowSkeleton isLandscape />;
    }
    return (
        <HiddenIfEmpty hasContent={Boolean(items?.length)}>
            <Row heading={<TitleRowHeading data={data} />}>
                {items?.map((item) => (
                    <LandscapeCard
                        key={item.title.id}
                        title={item.title}
                        path={getWatchPath(item)}
                        isPlayable
                        progress={<PlaybackProgress state={item.state ?? undefined} />}
                        details={<ItemToWatchDetails item={item} />}
                    />
                ))}
            </Row>
        </HiddenIfEmpty>
    );
};

const WatchlistRow = ({ data }: TitleRowProps) => {
    const titles = usePersonalRow(fetchWatchlist);
    const savedIds = useWatchlistTitleIds();
    if (titles === undefined) {
        return <RowSkeleton />;
    }
    // Titles disappear as soon as the viewer removes them
    const savedTitles = titles?.filter(({ id }) => !savedIds || savedIds.has(id)) ?? [];
    return (
        <HiddenIfEmpty hasContent={savedTitles.length > 0}>
            <Row heading={<TitleRowHeading data={data} />}>
                <PosterCards titles={savedTitles} />
            </Row>
        </HiddenIfEmpty>
    );
};

const RecommendationRow = ({ data }: TitleRowProps) => {
    const recommendation = usePersonalRow(fetchRecommendation);
    if (recommendation === undefined) {
        return <RowSkeleton />;
    }
    return (
        <HiddenIfEmpty hasContent={Boolean(recommendation?.titles.length)}>
            <Row heading={<TitleRowHeading data={data} watchedTitle={recommendation?.basedOn.name} />}>
                <PosterCards titles={recommendation?.titles ?? []} />
            </Row>
        </HiddenIfEmpty>
    );
};

const UpcomingEpisodesRow = ({ data }: TitleRowProps) => (
    <HiddenIfEmpty hasContent={data.loaded.upcomingEpisodes.length > 0}>
        <Row heading={<TitleRowHeading data={data} />}>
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
