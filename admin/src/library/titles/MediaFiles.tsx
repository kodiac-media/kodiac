import { gql } from "@apollo/client";
import { Alert, PrettyBytes, useStackApi } from "@dextinity/admin";
import { ChatCommunication, Cut, Link, LoudnessFull, Video } from "@dextinity/admin-icons";
import { Chip, Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { MonospaceText } from "@src/common/MonospaceText";
import { type ReactNode, useState } from "react";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";

import { AssignFileDialog } from "../AssignFileDialog";
import { dynamicRangeLabels } from "../dynamicRangeLabels";
import { MediaFileProblem } from "../enums/MediaFileProblem";
import { VideoQuality } from "../enums/VideoQuality";
import { Fact, FactsGrid } from "../Facts";
import { formatDuration, getChannelName, getCodecName, getContainerName } from "../streamFormats";
import { EditionDialog } from "./EditionDialog";
import type { GQLMediaFileDetailsFragment } from "./MediaFiles.generated";
import { NoFiles } from "./NoFiles";
import { TrackList } from "./TrackList";

export const mediaFileFragment = gql`
    fragment MediaFileDetails on MediaFile {
        id
        path
        edition
        isEditionChangedManually
        size
        container
        durationMs
        bitRate
        quality
        problem
        createdAt
        libraryId
        videoStreams {
            codec
            profile
            width
            height
            bitDepth
            frameRate
            dynamicRange
        }
        audioStreams {
            index
            codec
            channels
            language
            title
            isDefault
            isHidden
        }
        subtitleStreams {
            index
            codec
            language
            title
            isDefault
            isHidden
            isForced
        }
    }
`;

interface MediaFilesProps {
    files: GQLMediaFileDetailsFragment[];
    /** Only movies have editions */
    hasEditions?: boolean;
}

export function MediaFiles({ files, hasEditions = false }: MediaFilesProps) {
    if (files.length === 0) {
        return <NoFiles />;
    }

    return (
        <Files>
            {files.length > 1 && (
                <div>
                    <Typography variant="h5">
                        <FormattedMessage
                            id="library.mediaFiles.count"
                            defaultMessage="{count, plural, one {# file} other {# files}}"
                            values={{ count: files.length }}
                        />
                    </Typography>
                    <Typography color="textSecondary">
                        {new Set(files.map(({ edition }) => edition)).size > 1 ? (
                            <FormattedMessage
                                id="library.mediaFiles.editionChoice"
                                defaultMessage="Viewers choose the edition. If it has several files, Kodiac plays the one that fits the device best."
                            />
                        ) : (
                            <FormattedMessage id="library.mediaFiles.choice" defaultMessage="Kodiac plays the file that fits the device best." />
                        )}
                    </Typography>
                </div>
            )}
            {[...files].sort(compareFiles).map((file, index) => (
                <FileCard key={file.id} file={file} number={files.length > 1 ? index + 1 : undefined} hasEditions={hasEditions} />
            ))}
        </Files>
    );
}

/** Puts the normal edition and its best file first */
function compareFiles(a: GQLMediaFileDetailsFragment, b: GQLMediaFileDetailsFragment): number {
    const getPixels = ({ videoStreams: [video] }: GQLMediaFileDetailsFragment) => (video ? video.width * video.height : 0);
    return (a.edition ?? "").localeCompare(b.edition ?? "") || getPixels(b) - getPixels(a) || b.size - a.size;
}

function FileCard({ file, number, hasEditions }: { file: GQLMediaFileDetailsFragment; number?: number; hasEditions: boolean }) {
    const stackApi = useStackApi();
    const [isAssigning, setIsAssigning] = useState(false);
    const [isEditionDialogOpen, setIsEditionDialogOpen] = useState(false);
    const { path, edition, size, quality, problem, audioStreams, subtitleStreams, videoStreams } = file;
    const nameStart = path.lastIndexOf("/") + 1;
    const dynamicRange = videoStreams[0] && dynamicRangeLabels[videoStreams[0].dynamicRange];

    return (
        <Paper variant="outlined">
            <Header>
                {number && <FileNumber>{number}</FileNumber>}
                <FileName>
                    <Typography variant="subtitle1">{path.slice(nameStart)}</Typography>
                    <Folder>{path.slice(0, nameStart)}</Folder>
                </FileName>
                {edition && <Chip label={edition} />}
                {quality && <Chip label={<VideoQuality value={quality} />} />}
                {dynamicRange && <Chip label={dynamicRange} />}
                <Typography variant="subtitle1">
                    <PrettyBytes value={size} />
                </Typography>
                <ActionsMenu
                    actions={[
                        ...(hasEditions
                            ? [
                                  {
                                      label: <FormattedMessage id="library.editionDialog.title" defaultMessage="Change edition" />,
                                      icon: <Cut />,
                                      onClick: () => setIsEditionDialogOpen(true),
                                  },
                              ]
                            : []),
                        {
                            label: <FormattedMessage id="library.assignFileDialog.title" defaultMessage="Assign file" />,
                            icon: <Link />,
                            onClick: () => setIsAssigning(true),
                        },
                    ]}
                />
            </Header>
            <Content>
                {problem && (
                    <Alert severity="warning">
                        <MediaFileProblem value={problem} />
                    </Alert>
                )}
                <div>
                    <SectionTitle icon={<Video />}>
                        <FormattedMessage id="library.mediaFiles.video" defaultMessage="Video and file" />
                    </SectionTitle>
                    <FileFacts file={file} />
                </div>
                <Tracks>
                    <div>
                        <SectionTitle icon={<LoudnessFull />}>
                            <FormattedMessage
                                id="library.mediaFiles.audio"
                                defaultMessage="Audio ({count})"
                                values={{ count: audioStreams.length }}
                            />
                        </SectionTitle>
                        <TrackList
                            fileId={file.id}
                            type="audio"
                            tracks={audioStreams.map(({ codec, channels, ...track }) => ({
                                ...track,
                                formats: [getCodecName(codec), getChannelName(channels)],
                            }))}
                        />
                    </div>
                    <div>
                        <SectionTitle icon={<ChatCommunication />}>
                            <FormattedMessage
                                id="library.mediaFiles.subtitles"
                                defaultMessage="Subtitles ({count})"
                                values={{ count: subtitleStreams.length }}
                            />
                        </SectionTitle>
                        <TrackList
                            fileId={file.id}
                            type="subtitles"
                            tracks={subtitleStreams.map(({ codec, ...track }) => ({ ...track, formats: [getCodecName(codec)] }))}
                        />
                    </div>
                </Tracks>
            </Content>
            {isEditionDialogOpen && <EditionDialog file={file} onClose={() => setIsEditionDialogOpen(false)} />}
            {isAssigning && (
                <AssignFileDialog
                    fileId={file.id}
                    libraryId={file.libraryId}
                    onClose={() => setIsAssigning(false)}
                    // The file is on another page now, and this one may not exist anymore
                    onAssigned={() => stackApi?.goBack()}
                />
            )}
        </Paper>
    );
}

function FileFacts({ file: { durationMs, videoStreams, bitRate, container, createdAt } }: { file: GQLMediaFileDetailsFragment }) {
    const intl = useIntl();
    const video = videoStreams[0];

    return (
        <FactsGrid>
            {durationMs && (
                <Fact label={<FormattedMessage id="library.title.runtime" defaultMessage="Running time" />}>{formatDuration(durationMs)}</Fact>
            )}
            {video && (
                <>
                    <Fact label={<FormattedMessage id="library.mediaFile.resolution" defaultMessage="Resolution" />}>
                        {`${video.width} × ${video.height}`}
                    </Fact>
                    <Fact label={<FormattedMessage id="library.mediaFile.codec" defaultMessage="Codec" />}>
                        {[getCodecName(video.codec), video.profile].filter(Boolean).join(", ")}
                    </Fact>
                    <Fact label={<FormattedMessage id="library.mediaFile.bitDepth" defaultMessage="Color depth" />}>{`${video.bitDepth} bit`}</Fact>
                </>
            )}
            {video?.frameRate && (
                <Fact label={<FormattedMessage id="library.mediaFile.frameRate" defaultMessage="Frame rate" />}>
                    {`${intl.formatNumber(video.frameRate, { maximumFractionDigits: 3 })} fps`}
                </Fact>
            )}
            {bitRate && (
                <Fact label={<FormattedMessage id="library.mediaFile.bitRate" defaultMessage="Bit rate" />}>
                    {`${intl.formatNumber(bitRate / 1_000_000, { maximumFractionDigits: 1 })} Mbit/s`}
                </Fact>
            )}
            {container && (
                <Fact label={<FormattedMessage id="library.mediaFile.container" defaultMessage="Container" />}>{getContainerName(container)}</Fact>
            )}
            <Fact label={<FormattedMessage id="library.title.createdAt" defaultMessage="Added" />}>
                <FormattedDate value={createdAt} dateStyle="medium" timeStyle="short" />
            </Fact>
        </FactsGrid>
    );
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
    return (
        <SectionTitleRoot>
            {icon}
            <Typography variant="subtitle1">{children}</Typography>
        </SectionTitleRoot>
    );
}

const Files = styled("div")(({ theme }) => ({
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(4),
}));

const Header = styled("div")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing(3),
    padding: theme.spacing(4),
    borderBottom: `1px solid ${theme.palette.divider}`,
}));

const FileNumber = styled("div")(({ theme }) => ({
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    width: 32,
    height: 32,
    borderRadius: "50%",
    backgroundColor: theme.palette.grey[900],
    color: theme.palette.common.white,
    fontWeight: 700,
}));

const FileName = styled("div")({
    flex: "1 1 200px",
    minWidth: 0,
    overflowWrap: "anywhere",
});

const Folder = styled(MonospaceText)(({ theme }) => ({
    color: theme.palette.text.secondary,
}));

const Content = styled("div")(({ theme }) => ({
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(6),
    padding: theme.spacing(4),
}));

const Tracks = styled("div")(({ theme }) => ({
    display: "grid",
    gap: theme.spacing(6, 10),
    [theme.breakpoints.up("lg")]: { gridTemplateColumns: "1fr 1fr" },
}));

const SectionTitleRoot = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(2),
    marginBottom: theme.spacing(2),
}));
