import { gql, useApolloClient, useQuery } from "@apollo/client";
import {
    Button,
    CrudContextMenu,
    dataGridDateTimeColumn,
    DataGridToolbar,
    FillSpace,
    type GridColDef,
    StackLink,
    Tooltip,
    useDataGridUrlState,
    usePersistentColumnState,
    useStackSwitchApi,
} from "@dextinity/admin";
import { Add, Edit, Reload } from "@dextinity/admin-icons";
import { IconButton } from "@mui/material";
import { DataGrid, type GridSlotsComponent } from "@mui/x-data-grid";
import { messageDescriptorMapToValueOptions } from "@src/common/enums/messageDescriptorMapToValueOptions";
import { useMemo } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { LibraryScanStatusChip } from "../enums/LibraryScanStatusChip";
import { LibraryType, libraryTypeMessageDescriptorMap } from "../enums/LibraryType";
import type {
    GQLDeleteLibraryMutation,
    GQLDeleteLibraryMutationVariables,
    GQLLibrariesGridItemFragment,
    GQLLibrariesGridQuery,
    GQLLibrariesGridQueryVariables,
    GQLScanLibraryMutation,
    GQLScanLibraryMutationVariables,
} from "./LibrariesGrid.generated";

const POLL_INTERVAL_MS = 2000;

const librariesFragment = gql`
    fragment LibrariesGridItem on Library {
        id
        name
        type
        folder
        titleCount
        problemCount
        scanStatus
        scanError
        scannedAt
    }
`;

const librariesQuery = gql`
    query LibrariesGrid {
        libraries {
            ...LibrariesGridItem
        }
    }
    ${librariesFragment}
`;

const scanLibraryMutation = gql`
    mutation ScanLibrary($id: ID!) {
        scanLibrary(id: $id) {
            id
            scanStatus
            scanError
        }
    }
`;

const deleteLibraryMutation = gql`
    mutation DeleteLibrary($id: ID!) {
        deleteLibrary(id: $id)
    }
`;

function LibrariesGridToolbar() {
    return (
        <DataGridToolbar>
            <FillSpace />
            <Button responsive startIcon={<Add />} component={StackLink} pageName="add" payload="add">
                <FormattedMessage id="library.librariesGrid.newEntry" defaultMessage="New library" />
            </Button>
        </DataGridToolbar>
    );
}

export function LibrariesGrid() {
    const client = useApolloClient();
    const intl = useIntl();
    const stackSwitchApi = useStackSwitchApi();
    const dataGridProps = { ...useDataGridUrlState(), ...usePersistentColumnState("LibrariesGrid") };

    const { data, previousData, loading, error, startPolling, stopPolling } = useQuery<GQLLibrariesGridQuery, GQLLibrariesGridQueryVariables>(
        librariesQuery,
        {
            fetchPolicy: "cache-and-network",
            // Shows the progress of scans
            onCompleted: ({ libraries }) => {
                if (libraries.some(({ scanStatus }) => scanStatus === "running")) {
                    startPolling(POLL_INTERVAL_MS);
                } else {
                    stopPolling();
                }
            },
            notifyOnNetworkStatusChange: true,
        },
    );

    const columns = useMemo<GridColDef<GQLLibrariesGridItemFragment>[]>(
        () => [
            { field: "name", headerName: intl.formatMessage({ id: "library.name", defaultMessage: "Name" }), flex: 1, minWidth: 150 },
            {
                field: "type",
                headerName: intl.formatMessage({ id: "library.type", defaultMessage: "Type" }),
                type: "singleSelect",
                valueOptions: messageDescriptorMapToValueOptions(libraryTypeMessageDescriptorMap, intl),
                renderCell: ({ row }) => <LibraryType value={row.type} />,
                width: 110,
            },
            { field: "folder", headerName: intl.formatMessage({ id: "library.folder", defaultMessage: "Folder" }), flex: 1, minWidth: 150 },
            {
                field: "titleCount",
                headerName: intl.formatMessage({ id: "library.titleCount", defaultMessage: "Titles" }),
                type: "number",
                width: 90,
            },
            {
                field: "problemCount",
                headerName: intl.formatMessage({ id: "library.problemCount", defaultMessage: "Problems" }),
                type: "number",
                width: 110,
            },
            {
                field: "scanStatus",
                headerName: intl.formatMessage({ id: "library.scanStatus", defaultMessage: "Scan" }),
                renderCell: ({ row }) => <LibraryScanStatusChip status={row.scanStatus} error={row.scanError} />,
                width: 130,
            },
            {
                ...dataGridDateTimeColumn,
                field: "scannedAt",
                headerName: intl.formatMessage({ id: "library.scannedAt", defaultMessage: "Last scan" }),
                width: 170,
            },
            {
                field: "actions",
                headerName: "",
                type: "actions",
                align: "right",
                sortable: false,
                filterable: false,
                width: 150,
                renderCell: ({ row }) => (
                    <>
                        <Tooltip title={<FormattedMessage id="library.librariesGrid.scan" defaultMessage="Scan now" />}>
                            <span>
                                <IconButton
                                    color="primary"
                                    aria-label={intl.formatMessage({ id: "library.librariesGrid.scan", defaultMessage: "Scan now" })}
                                    disabled={row.scanStatus === "running"}
                                    onClick={async (event) => {
                                        event.stopPropagation();
                                        await client.mutate<GQLScanLibraryMutation, GQLScanLibraryMutationVariables>({
                                            mutation: scanLibraryMutation,
                                            variables: { id: row.id },
                                            refetchQueries: [librariesQuery],
                                        });
                                    }}
                                >
                                    <Reload />
                                </IconButton>
                            </span>
                        </Tooltip>
                        <IconButton
                            color="primary"
                            aria-label={intl.formatMessage({ id: "library.librariesGrid.edit", defaultMessage: "Edit" })}
                            component={StackLink}
                            pageName="edit"
                            payload={row.id}
                        >
                            <Edit />
                        </IconButton>
                        <CrudContextMenu
                            onDelete={async () => {
                                await client.mutate<GQLDeleteLibraryMutation, GQLDeleteLibraryMutationVariables>({
                                    mutation: deleteLibraryMutation,
                                    variables: { id: row.id },
                                });
                            }}
                            refetchQueries={[librariesQuery]}
                        />
                    </>
                ),
            },
        ],
        [client, intl],
    );

    if (error) {
        throw error;
    }
    const rows = (data ?? previousData)?.libraries ?? [];

    return (
        <DataGrid
            {...dataGridProps}
            rows={rows}
            columns={columns}
            loading={loading && rows.length === 0}
            showToolbar
            slots={{ toolbar: LibrariesGridToolbar as GridSlotsComponent["toolbar"] }}
            onRowClick={({ row }) => stackSwitchApi.activatePage("edit", row.id)}
        />
    );
}
