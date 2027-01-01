import { gql } from "@apollo/client";
import { useStackApi } from "@dextinity/admin";
import { Fragment, useState } from "react";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";

import { dynamicRangeLabels } from "../dynamicRangeLabels";
import { VideoQuality } from "../enums/VideoQuality";
import { normalizeLanguages } from "../streamLanguages";
import { EpisodeActionsMenu } from "./EpisodeActionsMenu";
import { EpisodeStillDialog } from "./EpisodeStillDialog";
import type { GQLEpisodeTileFragment } from "./EpisodeTiles.generated";
import { formatEpisodeCode } from "./formatEpisodeCode";
import { getEpisodeName, getNumberedEpisodeName } from "./getEpisodeName";
import { MediaTile, MediaTiles, MissingMediaTile } from "./MediaTile";
import { Runtime } from "./Runtime";

export const episodeTileFragment = gql`
    fragment EpisodeTile on Episode {
        id
        number
        name(language: $language)
        airDate
        fileRuntimeMinutes
        episodesInFile {
            id
            number
            name(language: $language)
        }
        stillUrl(width: 640)
        files {
            id
            libraryId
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

interface EpisodeTilesProps {
    seasonNumber: number;
    episodes: GQLEpisodeTileFragment[];
}

/** The surrounding `StackSwitch` needs a page `episode`. */
export function EpisodeTiles({ seasonNumber, episodes }: EpisodeTilesProps) {
    const intl = useIntl();
    const stackApi = useStackApi();
    // Without its last file, the season may not exist anymore
    const hasSingleEpisode = episodes.filter(({ files }) => files.length > 0).length === 1;
    const [changedEpisode, setChangedEpisode] = useState<{ id: string; name: string }>();

    return (
        <>
            <MediaTiles format="still">
                {episodes.map((episode) => {
                    const { id, number, fileRuntimeMinutes, episodesInFile, stillUrl } = episode;
                    const name = getNumberedEpisodeName(intl, episodesInFile);
                    if (episode.files.length === 0) {
                        return <MissingMediaTile key={id} format="still" name={name} details={<EpisodeDetails episode={episode} />} />;
                    }
                    return (
                        <MediaTile
                            key={id}
                            format="still"
                            name={name}
                            pageName="episode"
                            id={id}
                            imageUrl={stillUrl}
                            badge={fileRuntimeMinutes && <Runtime minutes={fileRuntimeMinutes} />}
                            details={<EpisodeDetails episode={episode} />}
                            menu={
                                <EpisodeActionsMenu
                                    files={episode.files}
                                    onAssigned={hasSingleEpisode ? () => stackApi?.goBack() : undefined}
                                    onChangeStill={() =>
                                        setChangedEpisode({ id, name: `${formatEpisodeCode(seasonNumber, number)} ${getEpisodeName(intl, episode)}` })
                                    }
                                />
                            }
                        />
                    );
                })}
            </MediaTiles>
            {changedEpisode && <EpisodeStillDialog episode={changedEpisode} onClose={() => setChangedEpisode(undefined)} />}
        </>
    );
}

function EpisodeDetails({ episode: { airDate, files } }: { episode: GQLEpisodeTileFragment }) {
    const [file] = files;
    const languages = normalizeLanguages(files.flatMap(({ audioStreams }) => audioStreams.flatMap(({ language }) => language ?? [])));
    const details = [
        airDate && <FormattedDate value={airDate} dateStyle="medium" timeZone="UTC" />,
        file?.quality && <VideoQuality value={file.quality} />,
        file?.videoStreams[0] && dynamicRangeLabels[file.videoStreams[0].dynamicRange],
        languages.join(", ").toUpperCase(),
        files.length > 1 && (
            <FormattedMessage
                id="library.episode.fileCount"
                defaultMessage="{count, plural, one {# file} other {# files}}"
                values={{ count: files.length }}
            />
        ),
    ].filter(Boolean);

    return details.map((detail, index) => (
        <Fragment key={index}>
            {index > 0 && " · "}
            {detail}
        </Fragment>
    ));
}
