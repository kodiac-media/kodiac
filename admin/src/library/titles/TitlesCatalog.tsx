import { StatusWarningSolid } from "@dextinity/admin-icons";
import { Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { LoadMore } from "@src/common/LoadMore";
import { QueryError } from "@src/common/QueryError";
import { useEffect, useLayoutEffect, useRef } from "react";

import { MetadataStatus } from "../enums/MetadataStatus";
import { VideoQuality } from "../enums/VideoQuality";
import { LoadingMediaTile, MediaTile, MediaTiles } from "./MediaTile";
import { MissingEpisodeCount } from "./MissingEpisodes";
import { TitleActionsMenu } from "./TitleActionsMenu";
import type { CatalogScrollPosition, TitlesViewProps } from "./TitlesList";
import { hasMetadataProblem } from "./TitleStatusHint";
import { useTitlesQuery } from "./useTitlesQuery";
import type { GQLTitlesListItemFragment } from "./useTitlesQuery.generated";

export const CATALOG_PAGE_SIZE = 40;
/** Fills the screen. More would only delay the titles. */
const LOADING_TILE_COUNT = 18;

interface TitlesCatalogProps extends TitlesViewProps {
    libraryId: string;
    isScanning: boolean;
    totalCount: number;
    scrollPosition: CatalogScrollPosition;
}

/** Loads more titles while scrolling. `page` is the last loaded page, so that all of them are there again when the user comes back from a title. */
export function TitlesCatalog({
    libraryId,
    isScanning,
    titles,
    totalCount,
    loading,
    state,
    onChange,
    emptyState,
    scrollPosition,
    onRefresh,
    onChangeImages,
    onMatch,
}: TitlesCatalogProps) {
    const { page, search, filter, sort } = state;
    const scrollRef = useRef<HTMLDivElement>(null);
    const hasTitles = titles.length > 0;
    const actions = { onRefresh, onChangeImages, onMatch };

    useLayoutEffect(() => {
        if (hasTitles) {
            scrollRef.current?.scrollTo({ top: scrollPosition.current });
        }
    }, [hasTitles, scrollPosition]);

    const resultsKey = JSON.stringify([search, filter, sort]);
    const shownResultsKey = useRef(resultsKey);
    useEffect(() => {
        if (shownResultsKey.current !== resultsKey) {
            shownResultsKey.current = resultsKey;
            scrollRef.current?.scrollTo({ top: 0 });
        }
    }, [resultsKey]);

    return (
        <ScrollArea
            ref={scrollRef}
            aria-busy={loading}
            onScroll={({ currentTarget }) => {
                scrollPosition.current = currentTarget.scrollTop;
            }}
        >
            {hasTitles ? (
                <>
                    <MediaTiles format="poster">
                        {titles.map((title) => (
                            <Tile key={title.id} title={title} {...actions} />
                        ))}
                        {Array.from({ length: page }, (_, index) => (index + 1) * CATALOG_PAGE_SIZE)
                            .filter((offset) => offset < totalCount)
                            .map((offset) => (
                                <MoreTiles
                                    key={offset}
                                    libraryId={libraryId}
                                    isScanning={isScanning}
                                    state={state}
                                    offset={offset}
                                    totalCount={totalCount}
                                    {...actions}
                                />
                            ))}
                    </MediaTiles>
                    {(page + 1) * CATALOG_PAGE_SIZE < totalCount && <LoadMore key={page} onVisible={() => onChange({ page: page + 1 })} />}
                </>
            ) : loading ? (
                <MediaTiles format="poster">
                    {Array.from({ length: LOADING_TILE_COUNT }, (_, index) => (
                        <LoadingMediaTile key={index} format="poster" />
                    ))}
                </MediaTiles>
            ) : (
                emptyState
            )}
        </ScrollArea>
    );
}

interface MoreTilesProps extends Pick<TitlesViewProps, "state" | "onRefresh" | "onChangeImages" | "onMatch"> {
    libraryId: string;
    isScanning: boolean;
    offset: number;
    totalCount: number;
}

function MoreTiles({ libraryId, isScanning, state, offset, totalCount, ...actions }: MoreTilesProps) {
    const { data, error, refetch } = useTitlesQuery({ libraryId, isScanning, state, offset, limit: CATALOG_PAGE_SIZE });

    if (data) {
        return data.titles.nodes.map((title) => <Tile key={title.id} title={title} {...actions} />);
    }
    if (error) {
        return (
            <FullRow>
                <QueryError error={error} onRetry={() => refetch()} />
            </FullRow>
        );
    }
    // Keeps the place, so that the scroll position stays
    return Array.from({ length: Math.min(CATALOG_PAGE_SIZE, totalCount - offset) }, (_, index) => <LoadingMediaTile key={index} format="poster" />);
}

interface TileProps extends Pick<TitlesViewProps, "onRefresh" | "onChangeImages" | "onMatch"> {
    title: GQLTitlesListItemFragment;
}

function Tile({ title, onRefresh, onChangeImages, onMatch }: TileProps) {
    const { id, name, year, posterUrl, metadataStatus, fileSummary, missingEpisodeCount } = title;

    return (
        <MediaTile
            format="poster"
            name={name}
            pageName="media"
            id={id}
            imageUrl={posterUrl}
            placeholder={
                hasMetadataProblem(metadataStatus) && (
                    <>
                        <StatusWarningSolid color="warning" fontSize="large" />
                        <Typography variant="body2">
                            <MetadataStatus value={metadataStatus} />
                        </Typography>
                    </>
                )
            }
            hint={missingEpisodeCount > 0 && <MissingEpisodeCount count={missingEpisodeCount} />}
            details={
                <>
                    {year}
                    {year && fileSummary.quality && " · "}
                    {fileSummary.quality && <VideoQuality value={fileSummary.quality} />}
                </>
            }
            menu={
                <TitleActionsMenu
                    onRefresh={onRefresh && (() => onRefresh(title))}
                    onChangeImages={() => onChangeImages(title)}
                    onMatch={() => onMatch(title)}
                />
            }
        />
    );
}

const ScrollArea = styled("div")({
    position: "relative",
    height: "100%",
    overflowY: "auto",
});

const FullRow = styled("li")({
    gridColumn: "1 / -1",
});
