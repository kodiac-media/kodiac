import { gql } from "@apollo/client";
import { FieldSet, PrettyBytes, useStackSwitchApi } from "@dextinity/admin";
import { Image, Video } from "@dextinity/admin-icons";
import { Stack, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ActionsMenu, contextMenuArea } from "@src/common/ActionsMenu";
import { EditRowAction } from "@src/common/EditRowAction";
import { type ComponentProps, type ReactNode, useState } from "react";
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

interface EpisodeListProps {
    titleName: string;
    seasons: { id: string; number: number; posterUrl: string | null; episodes: GQLEpisodeListItemFragment[] }[];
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
            {seasons.map(({ id, number, posterUrl, episodes }) => (
                <SeasonRoot key={id}>
                    <SeasonActions>
                        <ActionsMenu
                            actions={[
                                {
                                    label: <FormattedMessage id="library.seasonActions.changePoster" defaultMessage="Change poster" />,
                                    icon: <Image />,
                                    onClick: () => setChangedSeason({ id, name: `${titleName}, ${getSeasonName(intl, number)}` }),
                                },
                            ]}
                        />
                    </SeasonActions>
                    <FieldSet
                        initiallyExpanded
                        disablePadding
                        title={
                            <SeasonTitle>
                                <TitlePoster url={posterUrl} width={36} />
                                <span>
                                    {getSeasonName(intl, number)}
                                    <EpisodeCount variant="body2" color="textSecondary">
                                        <FormattedMessage
                                            id="library.episodeList.count"
                                            defaultMessage="{count, plural, one {# episode} other {# episodes}}"
                                            values={{ count: episodes.length }}
                                        />
                                    </EpisodeCount>
                                </span>
                            </SeasonTitle>
                        }
                    >
                        <List>
                            {episodes.map((episode) => (
                                <EpisodeRow
                                    key={episode.id}
                                    episode={episode}
                                    onChangeStill={() =>
                                        setChangedEpisode({
                                            id: episode.id,
                                            name: `${formatEpisodeCode(number, episode.number)} ${getEpisodeName(intl, episode)}`,
                                        })
                                    }
                                />
                            ))}
                        </List>
                    </FieldSet>
                </SeasonRoot>
            ))}
            {changedEpisode && <EpisodeStillDialog episode={changedEpisode} onClose={() => setChangedEpisode(undefined)} />}
            {changedSeason && <SeasonPosterDialog season={changedSeason} onClose={() => setChangedSeason(undefined)} />}
        </Stack>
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

const SeasonRoot = styled("div")({
    position: "relative",
});

const SeasonTitle = styled("span")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(3),
}));

const EpisodeCount = styled((props: ComponentProps<typeof Typography>) => <Typography component="span" {...props} />)({
    display: "block",
    textTransform: "none",
});

/** Lies over the header of the `FieldSet`, because that is a button and must not contain another one. */
const SeasonActions = styled("div")(({ theme }) => ({
    position: "absolute",
    zIndex: 1,
    top: 0,
    right: theme.spacing(4),
    display: "flex",
    alignItems: "center",
    height: 60,
    [theme.breakpoints.up("sm")]: { height: 80 },
}));

const List = styled("ul")({
    margin: 0,
    padding: 0,
    listStyle: "none",
});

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
