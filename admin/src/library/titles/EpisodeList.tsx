import { gql } from "@apollo/client";
import { PrettyBytes, useStackSwitchApi } from "@dextinity/admin";
import { ChevronDown, Image, Video } from "@dextinity/admin-icons";
import { ButtonBase, Paper, Stack, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ActionsMenu, contextMenuArea } from "@src/common/ActionsMenu";
import { EditRowAction } from "@src/common/EditRowAction";
import { type ReactNode, useId, useState } from "react";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";

import { dynamicRangeLabels } from "../dynamicRangeLabels";
import { VideoQuality } from "../enums/VideoQuality";
import { normalizeLanguages } from "../streamLanguages";
import { EpisodeActionsMenu } from "./EpisodeActionsMenu";
import type { GQLEpisodeListItemFragment } from "./EpisodeList.generated";
import { EpisodeStillDialog } from "./EpisodeStillDialog";
import { formatEpisodeCode } from "./formatEpisodeCode";
import { getEpisodeName } from "./getEpisodeName";
import { getSeasonName } from "./getSeasonName";
import { NoFiles } from "./NoFiles";
import { SeasonPosterDialog } from "./SeasonPosterDialog";
import { TitlePoster } from "./TitlePoster";

export const episodeListItemFragment = gql`
    fragment EpisodeListItem on Episode {
        id
        number
        name(language: $language)
        airDate
        stillUrl(width: 256)
        files {
            id
            size
            quality
            videoStreams {
                dynamicRange
            }
            audioStreams {
                language
            }
        }
    }
`;

interface Season {
    id: string;
    number: number;
    posterUrl: string | null;
    episodes: GQLEpisodeListItemFragment[];
}

interface EpisodeListProps {
    titleName: string;
    seasons: Season[];
}

export function EpisodeList({ titleName, seasons }: EpisodeListProps) {
    const intl = useIntl();
    const [changedEpisode, setChangedEpisode] = useState<{ id: string; name: string }>();
    const [changedSeason, setChangedSeason] = useState<{ id: string; name: string }>();

    if (seasons.length === 0) {
        return <NoFiles />;
    }

    return (
        <Stack spacing={4}>
            {seasons.map((season) => (
                <SeasonCard
                    key={season.id}
                    season={season}
                    onChangePoster={(name) => setChangedSeason({ id: season.id, name: `${titleName}, ${name}` })}
                >
                    {season.episodes.map((episode) => (
                        <EpisodeRow
                            key={episode.id}
                            episode={episode}
                            onChangeStill={() =>
                                setChangedEpisode({
                                    id: episode.id,
                                    name: `${formatEpisodeCode(season.number, episode.number)} ${getEpisodeName(intl, episode)}`,
                                })
                            }
                        />
                    ))}
                </SeasonCard>
            ))}
            {changedEpisode && <EpisodeStillDialog episode={changedEpisode} onClose={() => setChangedEpisode(undefined)} />}
            {changedSeason && <SeasonPosterDialog season={changedSeason} onClose={() => setChangedSeason(undefined)} />}
        </Stack>
    );
}

interface SeasonCardProps {
    season: Season;
    onChangePoster: (seasonName: string) => void;
    /** Rows of the episodes */
    children: ReactNode;
}

function SeasonCard({ season: { number, posterUrl, episodes }, onChangePoster, children }: SeasonCardProps) {
    const intl = useIntl();
    const listId = useId();
    const [isExpanded, setIsExpanded] = useState(true);
    const name = getSeasonName(intl, number);
    const year = episodes.find(({ airDate }) => airDate)?.airDate?.slice(0, 4);
    // A file can contain several episodes
    const sizes = new Map(episodes.flatMap(({ files }) => files.map(({ id, size }) => [id, size])));

    return (
        <SeasonRoot variant="outlined">
            <SeasonPoster isExpanded={isExpanded}>
                <TitlePoster url={posterUrl} width="100%" />
            </SeasonPoster>
            <SeasonHeader>
                <SeasonToggle aria-expanded={isExpanded} aria-controls={listId} onClick={() => setIsExpanded(!isExpanded)}>
                    <span>
                        <Typography variant="h4" component="span" sx={{ display: "block" }}>
                            {name}
                        </Typography>
                        <Typography component="span" color="textSecondary">
                            <FormattedMessage
                                id="library.episodeList.count"
                                defaultMessage="{count, plural, one {# episode} other {# episodes}}"
                                values={{ count: episodes.length }}
                            />
                            {year && ` · ${year}`}
                            {" · "}
                            <PrettyBytes value={[...sizes.values()].reduce((sum, size) => sum + size, 0)} />
                        </Typography>
                    </span>
                    <ChevronDown sx={{ transform: isExpanded ? "rotate(180deg)" : undefined }} />
                </SeasonToggle>
                <ActionsMenu
                    actions={[
                        {
                            label: <FormattedMessage id="library.seasonActions.changePoster" defaultMessage="Change poster" />,
                            icon: <Image />,
                            onClick: () => onChangePoster(name),
                        },
                    ]}
                />
            </SeasonHeader>
            <List id={listId} hidden={!isExpanded}>
                {children}
            </List>
        </SeasonRoot>
    );
}

interface EpisodeRowProps {
    episode: GQLEpisodeListItemFragment;
    onChangeStill: () => void;
}

function EpisodeRow({ episode: { id, number, name, airDate, stillUrl, files }, onChangeStill }: EpisodeRowProps) {
    const intl = useIntl();
    const { activatePage } = useStackSwitchApi();
    const [file] = files;
    const dynamicRange = file?.videoStreams[0] && dynamicRangeLabels[file.videoStreams[0].dynamicRange];
    const languages = normalizeLanguages(files.flatMap(({ audioStreams }) => audioStreams.flatMap(({ language }) => language ?? [])));

    return (
        // The pencil does the same for the keyboard
        <Row {...contextMenuArea} onClick={() => activatePage("episode", id)}>
            <Still>{stillUrl ? <StillImage src={stillUrl} alt="" loading="lazy" /> : <Video color="disabled" />}</Still>
            <Name>
                <Typography variant="subtitle1">{`${number}. ${getEpisodeName(intl, { name, number })}`}</Typography>
                {airDate && (
                    <Typography variant="body2" color="textSecondary">
                        <FormattedDate value={airDate} dateStyle="medium" timeZone="UTC" />
                    </Typography>
                )}
            </Name>
            <Column label={<FormattedMessage id="library.title.quality" defaultMessage="Quality" />}>
                {file?.quality && <VideoQuality value={file.quality} />}
                {dynamicRange && `, ${dynamicRange}`}
            </Column>
            <Column label={<FormattedMessage id="library.title.audio" defaultMessage="Audio" />}>{languages.join(", ").toUpperCase() || "–"}</Column>
            <Column label={<FormattedMessage id="library.title.size" defaultMessage="Size" />}>
                <PrettyBytes value={files.reduce((sum, { size }) => sum + size, 0)} />
            </Column>
            {/* Also stops clicks in the menu */}
            <Actions onClick={(event) => event.stopPropagation()}>
                <EditRowAction pageName="episode" id={id} />
                <EpisodeActionsMenu onChangeStill={onChangeStill} />
            </Actions>
        </Row>
    );
}

function Column({ label, children }: { label: ReactNode; children: ReactNode }) {
    return (
        <ColumnRoot>
            <Typography variant="body2" color="textSecondary" sx={{ fontWeight: 400 }}>
                {label}
            </Typography>
            <Typography variant="body2" noWrap>
                {children}
            </Typography>
        </ColumnRoot>
    );
}

const SeasonRoot = styled(Paper)(({ theme }) => ({
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    gridTemplateRows: "auto 1fr",
    gridTemplateAreas: `"poster header" "episodes episodes"`,
    alignItems: "center",
    [theme.breakpoints.up("md")]: {
        gridTemplateAreas: `"poster header" "poster episodes"`,
        alignItems: "start",
    },
}));

const SeasonPoster = styled("div", { shouldForwardProp: (prop) => prop !== "isExpanded" })<{ isExpanded: boolean }>(({ theme, isExpanded }) => ({
    gridArea: "poster",
    width: 64,
    margin: theme.spacing(4, 2, 4, 4),
    [theme.breakpoints.up("md")]: {
        width: isExpanded ? 200 : 64,
        // Stays visible next to a long list, below the header of the page
        position: "sticky",
        top: 200,
    },
}));

const SeasonHeader = styled("div")(({ theme }) => ({
    gridArea: "header",
    display: "flex",
    alignItems: "center",
    alignSelf: "center",
    gap: theme.spacing(2),
    padding: theme.spacing(4),
}));

const SeasonToggle = styled(ButtonBase)(({ theme }) => ({
    flex: 1,
    justifyContent: "space-between",
    gap: theme.spacing(4),
    textAlign: "left",
    "&:focus-visible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: theme.spacing(1) },
}));

const List = styled("ul")(({ theme }) => ({
    gridArea: "episodes",
    margin: 0,
    padding: 0,
    borderTop: `1px solid ${theme.palette.divider}`,
    listStyle: "none",
}));

const Row = styled("li")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(4),
    padding: theme.spacing(2, 4),
    cursor: "pointer",
    "&:hover": { backgroundColor: theme.palette.grey[50] },
    "& + &": { borderTop: `1px solid ${theme.palette.divider}` },
}));

const Still = styled("div")(({ theme }) => ({
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    width: 96,
    aspectRatio: "16 / 9",
    overflow: "hidden",
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.grey[100],
}));

const StillImage = styled("img")({
    width: "100%",
    height: "100%",
    objectFit: "cover",
});

const Name = styled("div")({
    flex: 1,
    minWidth: 0,
    overflowWrap: "anywhere",
});

const Actions = styled("div")({
    display: "flex",
    flexShrink: 0,
});

const ColumnRoot = styled("div")(({ theme }) => ({
    display: "none",
    flexShrink: 0,
    width: 100,
    [theme.breakpoints.up("md")]: { display: "block" },
}));
