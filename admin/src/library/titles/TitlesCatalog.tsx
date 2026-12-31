import { Loading, StackLink } from "@dextinity/admin";
import { StatusWarningSolid, Video } from "@dextinity/admin-icons";
import { ButtonBase, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { contextMenuArea } from "@src/common/ActionsMenu";
import { useEffect, useRef } from "react";

import { MetadataStatus } from "../enums/MetadataStatus";
import { VideoQuality } from "../enums/VideoQuality";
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
                <Tiles>
                    {titles.map((title) => (
                        <Tile key={title.id} title={title} onRefresh={onRefresh} onChangeImages={onChangeImages} onMatch={onMatch} />
                    ))}
                </Tiles>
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
    const { id, name, year, posterUrl, metadataStatus, fileSummary } = title;

    return (
        <div {...contextMenuArea}>
            <PosterLink component={StackLink} pageName="media" payload={id} aria-label={name}>
                {posterUrl ? (
                    <Poster src={posterUrl} alt="" loading="lazy" />
                ) : hasMetadataProblem(metadataStatus) ? (
                    <>
                        <StatusWarningSolid color="warning" fontSize="large" />
                        <Typography variant="body2">
                            <MetadataStatus value={metadataStatus} />
                        </Typography>
                    </>
                ) : (
                    <Video color="disabled" fontSize="large" />
                )}
            </PosterLink>
            <Caption>
                <Texts>
                    <Typography variant="body2" noWrap title={name}>
                        {name}
                    </Typography>
                    <Typography variant="body2" color="textSecondary" noWrap sx={{ fontWeight: 400 }}>
                        {year}
                        {year && fileSummary.quality && " · "}
                        {fileSummary.quality && <VideoQuality value={fileSummary.quality} />}
                    </Typography>
                </Texts>
                <Menu>
                    <TitleActionsMenu
                        onRefresh={onRefresh && (() => onRefresh(title))}
                        onChangeImages={() => onChangeImages(title)}
                        onMatch={() => onMatch(title)}
                    />
                </Menu>
            </Caption>
        </div>
    );
}

const ScrollArea = styled("div")({
    position: "relative",
    height: "100%",
    overflowY: "auto",
});

const Tiles = styled("div")(({ theme }) => ({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
    gap: theme.spacing(4),
    padding: theme.spacing(4),
}));

const PosterLink = styled(ButtonBase)(({ theme }) => ({
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(2),
    aspectRatio: "2 / 3",
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: theme.palette.grey[100],
    color: theme.palette.text.primary,
    "&:hover, &:focus-visible": { outline: `2px solid ${theme.palette.primary.main}` },
})) as typeof ButtonBase;

const Poster = styled("img")({
    width: "100%",
    height: "100%",
    objectFit: "cover",
});

const Caption = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "flex-start",
    marginTop: theme.spacing(2),
}));

const Texts = styled("div")({
    flex: 1,
    minWidth: 0,
});

// Aligns the circle that the button shows on hover with the edge of the poster
const Menu = styled("div")({
    marginTop: -6,
});
