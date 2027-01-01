import { gql } from "@apollo/client";
import { PrettyBytes, StackLink } from "@dextinity/admin";
import { ChevronDown, Image, Video } from "@dextinity/admin-icons";
import { ButtonBase, Paper, Stack, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ActionsMenu, contextMenuArea } from "@src/common/ActionsMenu";
import { Fragment, type ReactNode, useId, useState } from "react";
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
import { Runtime } from "./Runtime";
import { SeasonPosterDialog } from "./SeasonPosterDialog";
import { TitlePoster } from "./TitlePoster";

export const episodeListItemFragment = gql`
    fragment EpisodeListItem on Episode {
        id
        number
        name(language: $language)
        airDate
        runtimeMinutes
        stillUrl(width: 640)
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
                        <EpisodeTile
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
    /** Tiles of the episodes */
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
            <SeasonHeader>
                <SeasonToggle aria-expanded={isExpanded} aria-controls={listId} onClick={() => setIsExpanded(!isExpanded)}>
                    <TitlePoster url={posterUrl} width={isExpanded ? 96 : 48} />
                    <SeasonTexts>
                        <Typography variant={isExpanded ? "h4" : "h5"} component="span">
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
                    </SeasonTexts>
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
            <Tiles id={listId} hidden={!isExpanded}>
                {children}
            </Tiles>
        </SeasonRoot>
    );
}

interface EpisodeTileProps {
    episode: GQLEpisodeListItemFragment;
    onChangeStill: () => void;
}

function EpisodeTile({ episode, onChangeStill }: EpisodeTileProps) {
    const intl = useIntl();
    const { id, number, airDate, runtimeMinutes, stillUrl, files } = episode;
    const name = `${number}. ${getEpisodeName(intl, episode)}`;
    const [file] = files;
    const dynamicRange = file?.videoStreams[0] && dynamicRangeLabels[file.videoStreams[0].dynamicRange];
    const languages = normalizeLanguages(files.flatMap(({ audioStreams }) => audioStreams.flatMap(({ language }) => language ?? [])));
    const formats = [file?.quality && <VideoQuality key="quality" value={file.quality} />, dynamicRange, languages.join(", ").toUpperCase()].filter(
        Boolean,
    );

    return (
        <TileRoot {...contextMenuArea}>
            <StillLink component={StackLink} pageName="episode" payload={id} aria-label={name}>
                {stillUrl ? <StillImage src={stillUrl} alt="" loading="lazy" /> : <Video color="disabled" fontSize="large" />}
                {runtimeMinutes && (
                    <RuntimeBadge variant="body2">
                        <Runtime minutes={runtimeMinutes} />
                    </RuntimeBadge>
                )}
            </StillLink>
            <Caption>
                <CaptionTexts>
                    <Typography variant="subtitle1" noWrap title={name}>
                        {name}
                    </Typography>
                    <Typography variant="body2" color="textSecondary" noWrap sx={{ fontWeight: 400 }}>
                        {airDate && <FormattedDate value={airDate} dateStyle="medium" timeZone="UTC" />}
                        {formats.map((format, index) => (
                            <Fragment key={index}>
                                {(index > 0 || airDate) && " · "}
                                {format}
                            </Fragment>
                        ))}
                    </Typography>
                </CaptionTexts>
                <CaptionMenu>
                    <EpisodeActionsMenu onChangeStill={onChangeStill} />
                </CaptionMenu>
            </Caption>
        </TileRoot>
    );
}

const SeasonRoot = styled(Paper)(({ theme }) => ({
    padding: theme.spacing(4),
}));

const SeasonHeader = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(2),
}));

const SeasonToggle = styled(ButtonBase)(({ theme }) => ({
    flex: 1,
    minWidth: 0,
    gap: theme.spacing(4),
    borderRadius: 4,
    textAlign: "left",
    "&:focus-visible": { outline: `2px solid ${theme.palette.primary.main}` },
}));

const SeasonTexts = styled("span")(({ theme }) => ({
    display: "flex",
    flex: 1,
    flexDirection: "column",
    gap: theme.spacing(1),
    minWidth: 0,
}));

const Tiles = styled("ul")(({ theme }) => ({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))",
    gap: theme.spacing(5, 4),
    margin: theme.spacing(4, 0, 0),
    padding: 0,
    listStyle: "none",
    "&[hidden]": { display: "none" },
}));

const TileRoot = styled("li")({
    minWidth: 0,
});

const StillLink = styled(ButtonBase)(({ theme }) => ({
    position: "relative",
    width: "100%",
    aspectRatio: "16 / 9",
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: theme.palette.grey[100],
    color: theme.palette.text.primary,
    "&:hover, &:focus-visible": { outline: `2px solid ${theme.palette.primary.main}` },
})) as typeof ButtonBase;

const StillImage = styled("img")({
    width: "100%",
    height: "100%",
    objectFit: "cover",
});

const RuntimeBadge = styled(Typography)(({ theme }) => ({
    position: "absolute",
    right: theme.spacing(2),
    bottom: theme.spacing(2),
    padding: theme.spacing(0, 1),
    borderRadius: 2,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    color: theme.palette.common.white,
}));

const Caption = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "flex-start",
    marginTop: theme.spacing(2),
}));

const CaptionTexts = styled("div")({
    flex: 1,
    minWidth: 0,
});

// Aligns the circle that the button shows on hover with the edge of the image
const CaptionMenu = styled("div")({
    marginTop: -6,
});
