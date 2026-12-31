import { gql } from "@apollo/client";
import { type GridColDef, PrettyBytes } from "@dextinity/admin";
import { DataGrid } from "@mui/x-data-grid";
import { MonospaceText } from "@src/common/MonospaceText";
import { useMemo } from "react";
import { useIntl } from "react-intl";

import { dynamicRangeLabels } from "../dynamicRangeLabels";
import { getCodecName } from "../streamFormats";
import { normalizeLanguages } from "../streamLanguages";
import type { GQLEpisodeFileFragment } from "./EpisodeFiles.generated";
import { NoFiles } from "./NoFiles";
import type { GQLTitlePageQuery } from "./TitlePage.generated";

export const episodeFileFragment = gql`
    fragment EpisodeFile on MediaFile {
        id
        path
        size
        videoStreams {
            codec
            height
            width
            bitDepth
            dynamicRange
        }
        audioStreams {
            language
            codec
        }
        subtitleStreams {
            language
        }
    }
`;

type Seasons = GQLTitlePageQuery["title"]["seasons"];

interface Row {
    id: string;
    episode: string;
    file: GQLEpisodeFileFragment;
}

function getRows(seasons: Seasons): Row[] {
    return seasons.flatMap((season) =>
        season.episodes.flatMap((episode) => {
            const number = `S${String(season.number).padStart(2, "0")}E${String(episode.number).padStart(2, "0")}`;
            return episode.files.map((file) => ({
                // A file can contain several episodes
                id: `${episode.id}-${file.id}`,
                episode: episode.name ? `${number} ${episode.name}` : number,
                file,
            }));
        }),
    );
}

function getVideoLabel({ videoStreams: [video] }: GQLEpisodeFileFragment): string {
    if (!video) {
        return "";
    }
    const bitDepth = video.bitDepth > 8 ? `${video.bitDepth} bit` : undefined;
    return [`${video.width}×${video.height}`, getCodecName(video.codec), bitDepth, dynamicRangeLabels[video.dynamicRange]].filter(Boolean).join(", ");
}

function getLanguagesLabel(streams: { language: string | null }[]): string {
    return normalizeLanguages(streams.flatMap(({ language }) => language ?? []))
        .join(", ")
        .toUpperCase();
}

export function EpisodeFiles({ seasons }: { seasons: Seasons }) {
    const intl = useIntl();
    const rows = useMemo(() => getRows(seasons), [seasons]);
    const columns = useMemo<GridColDef<Row>[]>(
        () => [
            {
                field: "episode",
                headerName: intl.formatMessage({ id: "library.episodeFiles.episode", defaultMessage: "Episode" }),
                flex: 1,
                minWidth: 200,
            },
            {
                field: "path",
                headerName: intl.formatMessage({ id: "library.mediaFile.path", defaultMessage: "File" }),
                valueGetter: (_, { file }) => file.path,
                renderCell: ({ value }) => <MonospaceText>{value}</MonospaceText>,
                flex: 2,
                minWidth: 250,
            },
            {
                field: "video",
                headerName: intl.formatMessage({ id: "library.episodeFiles.video", defaultMessage: "Video" }),
                valueGetter: (_, { file }) => getVideoLabel(file),
                renderCell: ({ value }) => <MonospaceText>{value}</MonospaceText>,
                width: 250,
            },
            {
                field: "audio",
                headerName: intl.formatMessage({ id: "library.episodeFiles.audio", defaultMessage: "Audio" }),
                valueGetter: (_, { file }) => getLanguagesLabel(file.audioStreams),
                width: 120,
            },
            {
                field: "subtitles",
                headerName: intl.formatMessage({ id: "library.episodeFiles.subtitles", defaultMessage: "Subtitles" }),
                valueGetter: (_, { file }) => getLanguagesLabel(file.subtitleStreams),
                width: 120,
            },
            {
                field: "size",
                headerName: intl.formatMessage({ id: "library.episodeFiles.size", defaultMessage: "Size" }),
                type: "number",
                valueGetter: (_, { file }) => file.size,
                renderCell: ({ row }) => <PrettyBytes value={row.file.size} />,
                width: 110,
            },
        ],
        [intl],
    );

    if (rows.length === 0) {
        return <NoFiles />;
    }

    return (
        <DataGrid
            autoHeight
            rows={rows}
            columns={columns}
            pageSizeOptions={[25, 50, 100]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            disableColumnFilter
            disableRowSelectionOnClick
        />
    );
}
