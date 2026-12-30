import { gql, useQuery } from "@apollo/client";
import {
    dataGridDateTimeColumn,
    DataGridToolbar,
    type GridColDef,
    GridFilterButton,
    GridToolbarQuickFilter,
    muiGridFilterToGql,
    muiGridSortToGql,
    StackLink,
    useBufferedRowCount,
    useDataGridRemote,
    usePersistentColumnState,
    useStackSwitchApi,
} from "@dextinity/admin";
import { Edit } from "@dextinity/admin-icons";
import { IconButton } from "@mui/material";
import { DataGrid, type GridSlotsComponent } from "@mui/x-data-grid";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { messageDescriptorMapToValueOptions } from "@src/common/enums/messageDescriptorMapToValueOptions";
import { useMemo } from "react";
import { useIntl } from "react-intl";

import { MetadataStatusChip, metadataStatusMessageDescriptorMap } from "../enums/MetadataStatusChip";
import { TitleType, titleTypeMessageDescriptorMap } from "../enums/TitleType";
import { TitlePoster } from "./TitlePoster";
import type { GQLTitlesGridItemFragment, GQLTitlesGridQuery, GQLTitlesGridQueryVariables } from "./TitlesGrid.generated";

const POSTER_WIDTH = 32;

const titlesFragment = gql`
    fragment TitlesGridItem on Title {
        id
        name(language: $language)
        type
        year
        metadataStatus
        createdAt
        posterUrl(width: 96)
        library {
            id
            name
        }
    }
`;

const titlesQuery = gql`
    query TitlesGrid($offset: Int!, $limit: Int!, $sort: [TitleSort!], $search: String, $filter: TitleFilter, $language: Language!) {
        titles(offset: $offset, limit: $limit, sort: $sort, search: $search, filter: $filter) {
            nodes {
                ...TitlesGridItem
            }
            totalCount
        }
    }
    ${titlesFragment}
`;

function TitlesGridToolbar() {
    return (
        <DataGridToolbar>
            <GridToolbarQuickFilter />
            <GridFilterButton />
        </DataGridToolbar>
    );
}

export function TitlesGrid() {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const stackSwitchApi = useStackSwitchApi();
    const dataGridProps = { ...useDataGridRemote({ queryParamsPrefix: "titles" }), ...usePersistentColumnState("TitlesGrid") };

    const columns = useMemo<GridColDef<GQLTitlesGridItemFragment>[]>(
        () => [
            {
                field: "poster",
                display: "flex",
                headerName: "",
                sortable: false,
                filterable: false,
                width: 72,
                renderCell: ({ row }) => <TitlePoster url={row.posterUrl} width={POSTER_WIDTH} />,
            },
            {
                field: "sortName",
                headerName: intl.formatMessage({ id: "library.title.name", defaultMessage: "Title" }),
                valueGetter: (_, row) => row.name,
                filterable: false,
                flex: 1,
                minWidth: 200,
            },
            {
                field: "type",
                headerName: intl.formatMessage({ id: "library.title.type", defaultMessage: "Type" }),
                type: "singleSelect",
                valueOptions: messageDescriptorMapToValueOptions(titleTypeMessageDescriptorMap, intl),
                renderCell: ({ row }) => <TitleType value={row.type} />,
                width: 100,
            },
            {
                field: "year",
                headerName: intl.formatMessage({ id: "library.title.year", defaultMessage: "Year" }),
                type: "number",
                valueFormatter: (value: number | null) => value?.toString() ?? "",
                width: 90,
            },
            {
                field: "library_name",
                headerName: intl.formatMessage({ id: "library.title.library", defaultMessage: "Library" }),
                valueGetter: (_, row) => row.library.name,
                filterable: false,
                width: 160,
            },
            {
                field: "metadataStatus",
                headerName: intl.formatMessage({ id: "library.title.metadata", defaultMessage: "Metadata" }),
                type: "singleSelect",
                valueOptions: messageDescriptorMapToValueOptions(metadataStatusMessageDescriptorMap, intl),
                renderCell: ({ row }) => <MetadataStatusChip value={row.metadataStatus} />,
                width: 150,
            },
            {
                ...dataGridDateTimeColumn,
                field: "createdAt",
                headerName: intl.formatMessage({ id: "library.title.createdAt", defaultMessage: "Added" }),
                width: 170,
            },
            {
                field: "actions",
                headerName: "",
                type: "actions",
                align: "right",
                sortable: false,
                filterable: false,
                width: 60,
                renderCell: ({ row }) => (
                    <IconButton
                        color="primary"
                        aria-label={intl.formatMessage({ id: "library.titlesGrid.edit", defaultMessage: "Edit" })}
                        component={StackLink}
                        pageName="edit"
                        payload={row.id}
                    >
                        <Edit />
                    </IconButton>
                ),
            },
        ],
        [intl],
    );

    const { filter, search } = muiGridFilterToGql(columns, dataGridProps.filterModel);
    const { data, loading, error } = useQuery<GQLTitlesGridQuery, GQLTitlesGridQueryVariables>(titlesQuery, {
        variables: {
            filter,
            search,
            language,
            sort: muiGridSortToGql(dataGridProps.sortModel, columns),
            offset: dataGridProps.paginationModel.page * dataGridProps.paginationModel.pageSize,
            limit: dataGridProps.paginationModel.pageSize,
        },
        fetchPolicy: "cache-and-network",
    });
    const rowCount = useBufferedRowCount(data?.titles.totalCount);
    if (error) {
        throw error;
    }

    return (
        <DataGrid
            {...dataGridProps}
            rows={data?.titles.nodes ?? []}
            rowCount={rowCount}
            columns={columns}
            loading={loading}
            showToolbar
            slots={{ toolbar: TitlesGridToolbar as GridSlotsComponent["toolbar"] }}
            onRowClick={({ row }) => stackSwitchApi.activatePage("edit", row.id)}
        />
    );
}
