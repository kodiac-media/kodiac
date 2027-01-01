import { Loading } from "@dextinity/admin";
import { StatusWarningSolid } from "@dextinity/admin-icons";
import { Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useEffect, useRef } from "react";

import { MetadataStatus } from "../enums/MetadataStatus";
import { VideoQuality } from "../enums/VideoQuality";
import { MediaTile, MediaTiles } from "./MediaTile";
import { MissingEpisodesChip } from "./MissingEpisodes";
import { TitleActionsMenu } from "./TitleActionsMenu";
import type { TitlesViewProps } from "./TitlesList";
import type { GQLTitlesListItemFragment } from "./TitlesList.generated";
import { hasMetadataProblem } from "./TitleStatusHint";

export function TitlesCatalog({ titles, loading, state: { page }, emptyState, onRefresh, onChangeImages, onMatch }: TitlesViewProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        scrollRef.current?.scrollTo({ top: 0 });
    }, [page]);

    return (
        <ScrollArea ref={scrollRef} aria-busy={loading}>
            {titles.length > 0 ? (
                <MediaTiles format="poster">
                    {titles.map((title) => (
                        <Tile key={title.id} title={title} onRefresh={onRefresh} onChangeImages={onChangeImages} onMatch={onMatch} />
                    ))}
                </MediaTiles>
            ) : loading ? (
                <Loading behavior="fillParent" />
            ) : (
                emptyState
            )}
        </ScrollArea>
    );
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
            warning={missingEpisodeCount > 0 && <MissingEpisodesChip count={missingEpisodeCount} />}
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
