import { gql, useQuery } from "@apollo/client";
import { type GridColDef, PrettyBytes } from "@dextinity/admin";
import { DataGrid } from "@mui/x-data-grid";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { MonospaceText } from "@src/common/MonospaceText";
import { useMemo } from "react";
import { useIntl } from "react-intl";

import type { GQLTitleFileFragment, GQLTitleFilesQuery, GQLTitleFilesQueryVariables } from "./TitleFiles.generated";

const titleFilesQuery = gql`
    query TitleFiles($id: ID!, $language: Language!) {
        title(id: $id) {
            id
            type
            files {
                ...TitleFile
            }
            seasons {
                id
                number
                episodes {
                    id
                    number
                    name(language: $language)
                    files {
                        ...TitleFile
                    }
                }
            }
        }
    }
    fragment TitleFile on MediaFile {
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

interface Row {
    id: string;
    episode?: string;
    file: GQLTitleFileFragment;
}

function getRows({ type, files, seasons }: GQLTitleFilesQuery["title"]): Row[] {
    if (type === "movie") {
        return files.map((file) => ({ id: file.id, file }));
    }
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

const dynamicRangeLabels = { sdr: undefined, hdr10: "HDR10", hlg: "HLG", dolbyVision: "Dolby Vision" };

function getVideoLabel({ videoStreams: [video] }: GQLTitleFileFragment): string {
    if (!video) {
        return "";
    }
    const bitDepth = video.bitDepth > 8 ? `${video.bitDepth} bit` : undefined;
    return [`${video.width}×${video.height}`, video.codec, bitDepth, dynamicRangeLabels[video.dynamicRange]].filter(Boolean).join(", ");
}

function getLanguagesLabel(streams: { language: string | null }[]): string {
    return [...new Set(streams.map(({ language }) => language ?? "?"))].join(", ");
}

export function TitleFiles({ id }: { id: string }) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const { data, loading, error } = useQuery<GQLTitleFilesQuery, GQLTitleFilesQueryVariables>(titleFilesQuery, {
        variables: { id, language },
        fetchPolicy: "cache-and-network",
    });

    const isSeries = data?.title.type === "series";
    const columns = useMemo<GridColDef<Row>[]>(
        () => [
            ...(isSeries
                ? [
                      {
                          field: "episode",
                          headerName: intl.formatMessage({ id: "library.titleFiles.episode", defaultMessage: "Episode" }),
                          flex: 1,
                          minWidth: 200,
                      },
                  ]
                : []),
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
                headerName: intl.formatMessage({ id: "library.titleFiles.video", defaultMessage: "Video" }),
                valueGetter: (_, { file }) => getVideoLabel(file),
                renderCell: ({ value }) => <MonospaceText>{value}</MonospaceText>,
                width: 250,
            },
            {
                field: "audio",
                headerName: intl.formatMessage({ id: "library.titleFiles.audio", defaultMessage: "Audio" }),
                valueGetter: (_, { file }) => getLanguagesLabel(file.audioStreams),
                width: 120,
            },
            {
                field: "subtitles",
                headerName: intl.formatMessage({ id: "library.titleFiles.subtitles", defaultMessage: "Subtitles" }),
                valueGetter: (_, { file }) => getLanguagesLabel(file.subtitleStreams),
                width: 120,
            },
            {
                field: "size",
                headerName: intl.formatMessage({ id: "library.titleFiles.size", defaultMessage: "Size" }),
                type: "number",
                valueGetter: (_, { file }) => file.size,
                renderCell: ({ row }) => <PrettyBytes value={row.file.size} />,
                width: 110,
            },
        ],
        [intl, isSeries],
    );

    if (error) {
        throw error;
    }

    return <DataGrid rows={data ? getRows(data.title) : []} columns={columns} loading={loading} disableColumnFilter disableRowSelectionOnClick />;
}
