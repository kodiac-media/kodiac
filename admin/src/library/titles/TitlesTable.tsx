import { dataGridDateTimeColumn, type GridColDef, PrettyBytes, Tooltip, usePersistentColumnState, useStackSwitchApi } from "@dextinity/admin";
import { styled } from "@mui/material/styles";
import { DataGrid } from "@mui/x-data-grid";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { EditRowAction } from "@src/common/EditRowAction";
import type { GQLTitleSortField } from "@src/graphql.generated";
import { type ReactNode, useMemo } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { dynamicRangeLabels } from "../dynamicRangeLabels";
import { TitleType } from "../enums/TitleType";
import { VideoQuality } from "../enums/VideoQuality";
import { getLanguageName, normalizeLanguages } from "../streamLanguages";
import { useGenreNames } from "../useGenreNames";
import { MissingEpisodeCount } from "./MissingEpisodes";
import { TitleActionsMenu } from "./TitleActionsMenu";
import { TitlePoster } from "./TitlePoster";
import type { TitlesViewProps } from "./TitlesList";
import { hasMetadataProblem, TitleStatusHint } from "./TitleStatusHint";
import type { GQLTitlesListItemFragment } from "./useTitlesQuery.generated";

const POSTER_WIDTH = 32;
const ROW_HEIGHT = 64;
const MAX_AUDIO_LANGUAGES = 3;

export function TitlesTable({ libraryType, titles, loading, state, onChange, emptyState, onRefresh, onChangeImages, onMatch }: TitlesViewProps) {
    const intl = useIntl();
    const stackSwitchApi = useStackSwitchApi();
    const columnState = usePersistentColumnState("TitlesTable");

    const columns = useMemo<GridColDef<GQLTitlesListItemFragment>[]>(
        () => [
            {
                field: "poster",
                display: "flex",
                headerName: "",
                sortable: false,
                width: 60,
                renderCell: ({ row }) => <TitlePoster url={row.smallPosterUrl} width={POSTER_WIDTH} />,
            },
            {
                field: "sortName",
                display: "flex",
                headerName: intl.formatMessage({ id: "library.title.name", defaultMessage: "Title" }),
                flex: 1,
                minWidth: 220,
                sortingOrder: ["asc", "desc"],
                renderCell: ({ row }) => (
                    <TwoLines
                        first={row.name}
                        second={
                            hasMetadataProblem(row.metadataStatus) ? <TitleStatusHint status={row.metadataStatus} /> : <Genres genres={row.genres} />
                        }
                    />
                ),
            },
            {
                field: "year",
                headerName: intl.formatMessage({ id: "library.title.year", defaultMessage: "Year" }),
                width: 80,
            },
            ...(libraryType === "movies"
                ? []
                : ([
                      {
                          field: "episodeCount",
                          headerName: intl.formatMessage({ id: "library.title.episodes", defaultMessage: "Episodes" }),
                          sortable: false,
                          width: 100,
                          display: "flex",
                          renderCell: ({ row }) =>
                              row.type === "movie" ? (
                                  <TitleType value="movie" />
                              ) : (
                                  <TwoLines
                                      first={row.episodeCount}
                                      second={row.missingEpisodeCount > 0 && <MissingEpisodeCount count={row.missingEpisodeCount} />}
                                  />
                              ),
                      },
                  ] satisfies GridColDef<GQLTitlesListItemFragment>[])),
            {
                field: "quality",
                display: "flex",
                headerName: intl.formatMessage({ id: "library.title.quality", defaultMessage: "Quality" }),
                sortable: false,
                width: 130,
                renderCell: ({ row: { type, fileSummary } }) => (
                    <TwoLines
                        first={
                            <>
                                {fileSummary.quality && <VideoQuality value={fileSummary.quality} />}
                                {/* A series always has many files */}
                                {type === "movie" && fileSummary.count > 1 && (
                                    <FormattedMessage
                                        id="library.titlesTable.fileCount"
                                        defaultMessage=" · {count, plural, one {# file} other {# files}}"
                                        values={{ count: fileSummary.count }}
                                    />
                                )}
                            </>
                        }
                        second={fileSummary.dynamicRange && dynamicRangeLabels[fileSummary.dynamicRange]}
                    />
                ),
            },
            {
                field: "audio",
                display: "flex",
                headerName: intl.formatMessage({ id: "library.title.audio", defaultMessage: "Audio" }),
                sortable: false,
                width: 120,
                renderCell: ({ row }) => <AudioLanguages codes={row.fileSummary.audioLanguages} />,
            },
            {
                field: "size",
                headerName: intl.formatMessage({ id: "library.title.size", defaultMessage: "Size" }),
                width: 100,
                renderCell: ({ row }) => <PrettyBytes value={row.fileSummary.size} />,
            },
            {
                ...dataGridDateTimeColumn,
                field: "createdAt",
                headerName: intl.formatMessage({ id: "library.title.createdAt", defaultMessage: "Added" }),
                width: 160,
            },
            {
                field: "actions",
                headerName: "",
                type: "actions",
                align: "right",
                sortable: false,
                width: 100,
                renderCell: ({ row }) => (
                    <>
                        <EditRowAction pageName="media" id={row.id} />
                        <TitleActionsMenu
                            onRefresh={onRefresh && (() => onRefresh(row))}
                            onChangeImages={() => onChangeImages(row)}
                            onMatch={() => onMatch(row)}
                        />
                    </>
                ),
            },
        ],
        [intl, libraryType, onRefresh, onChangeImages, onMatch],
    );

    return (
        <Grid
            {...columnState}
            rows={titles}
            columns={columns}
            loading={loading}
            rowHeight={ROW_HEIGHT}
            disableColumnFilter
            disableRowSelectionOnClick
            hideFooter
            sortingMode="server"
            sortingOrder={["desc", "asc"]}
            sortModel={[{ field: state.sort.field, sort: state.sort.direction }]}
            onSortModelChange={([item]) => item?.sort && onChange({ sort: { field: item.field as GQLTitleSortField, direction: item.sort } })}
            slots={{ noRowsOverlay: () => emptyState }}
            onRowClick={({ row }) => stackSwitchApi.activatePage("media", row.id)}
        />
    );
}

function Genres({ genres }: Pick<GQLTitlesListItemFragment, "genres">) {
    return useGenreNames(genres).join(", ");
}

function AudioLanguages({ codes }: { codes: string[] }) {
    const { language } = useAdminLanguage();
    const languages = normalizeLanguages(codes);
    const hiddenCount = languages.length - MAX_AUDIO_LANGUAGES;

    return (
        <Tooltip title={languages.map((code) => getLanguageName(code, language)).join(", ")}>
            <span>
                {languages.slice(0, MAX_AUDIO_LANGUAGES).join(", ").toUpperCase()}
                {hiddenCount > 0 && ` +${hiddenCount}`}
            </span>
        </Tooltip>
    );
}

function TwoLines({ first, second }: { first: ReactNode; second?: ReactNode }) {
    return (
        <Lines>
            <Line title={typeof first === "string" ? first : undefined}>{first}</Line>
            {second && <SecondLine title={typeof second === "string" ? second : undefined}>{second}</SecondLine>}
        </Lines>
    );
}

const Grid = styled(DataGrid<GQLTitlesListItemFragment>)({
    border: "none",
    "& .MuiDataGrid-row": { cursor: "pointer" },
});

const Lines = styled("div")({
    minWidth: 0,
    lineHeight: 1.45,
});

const Line = styled("div")({
    overflow: "hidden",
    textOverflow: "ellipsis",
});

const SecondLine = styled(Line)(({ theme }) => ({
    color: theme.palette.text.secondary,
    fontWeight: 400,
}));
