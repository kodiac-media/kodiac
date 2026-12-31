import { gql, useApolloClient, useQuery } from "@apollo/client";
import {
    Button,
    CrudContextMenu,
    dataGridDateTimeColumn,
    DataGridToolbar,
    FillSpace,
    type GridColDef,
    RowActionsItem,
    useDataGridUrlState,
    usePersistentColumnState,
    useStackSwitchApi,
} from "@dextinity/admin";
import { Add, Reload, Video } from "@dextinity/admin-icons";
import { DataGrid, type GridSlotsComponent, type GridToolbarProps } from "@mui/x-data-grid";
import { EditRowAction } from "@src/common/EditRowAction";
import { EmptyState } from "@src/common/EmptyState";
import { messageDescriptorMapToValueOptions } from "@src/common/enums/messageDescriptorMapToValueOptions";
import { useSuccessSnackbar } from "@src/common/feedback/useSuccessSnackbar";
import { MonospaceText } from "@src/common/MonospaceText";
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

export const scanLibraryMutation = gql`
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

interface LibrariesGridToolbarProps extends GridToolbarProps {
    onAdd?: () => void;
}

function LibrariesGridToolbar({ onAdd }: LibrariesGridToolbarProps) {
    return (
        <DataGridToolbar>
            <FillSpace />
            <AddLibraryButton onClick={onAdd} />
        </DataGridToolbar>
    );
}

function AddLibraryButton({ onClick }: { onClick?: () => void }) {
    return (
        <Button responsive startIcon={<Add />} onClick={onClick}>
            <FormattedMessage id="library.addLibrary" defaultMessage="Add library" />
        </Button>
    );
}

export function LibrariesGrid({ onAdd }: { onAdd: () => void }) {
    const client = useApolloClient();
    const intl = useIntl();
    const stackSwitchApi = useStackSwitchApi();
    const showSuccess = useSuccessSnackbar();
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
            {
                field: "folder",
                headerName: intl.formatMessage({ id: "library.folder", defaultMessage: "Folder" }),
                renderCell: ({ row }) => <MonospaceText>{row.folder}</MonospaceText>,
                flex: 1,
                minWidth: 150,
            },
            {
                field: "titleCount",
                headerName: intl.formatMessage({ id: "library.titleCount", defaultMessage: "Media" }),
                type: "number",
                width: 90,
            },
            {
                field: "scanStatus",
                headerName: intl.formatMessage({ id: "library.scanStatus", defaultMessage: "Scan" }),
                renderCell: ({ row }) => <LibraryScanStatusChip status={row.scanStatus} error={row.scanError} problemCount={row.problemCount} />,
                width: 200,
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
                width: 100,
                renderCell: ({ row }) => (
                    <>
                        <EditRowAction pageName="library" id={row.id} />
                        <CrudContextMenu
                            onDelete={async () => {
                                await client.mutate<GQLDeleteLibraryMutation, GQLDeleteLibraryMutationVariables>({
                                    mutation: deleteLibraryMutation,
                                    variables: { id: row.id },
                                });
                                showSuccess(
                                    <FormattedMessage id="library.deleted" defaultMessage="Library “{name}” deleted" values={{ name: row.name }} />,
                                );
                            }}
                            refetchQueries={[librariesQuery]}
                        >
                            <RowActionsItem
                                icon={<Reload />}
                                disabled={row.scanStatus === "running"}
                                onClick={() =>
                                    client.mutate<GQLScanLibraryMutation, GQLScanLibraryMutationVariables>({
                                        mutation: scanLibraryMutation,
                                        variables: { id: row.id },
                                        refetchQueries: [librariesQuery],
                                    })
                                }
                            >
                                <FormattedMessage id="library.scan" defaultMessage="Scan now" />
                            </RowActionsItem>
                        </CrudContextMenu>
                    </>
                ),
            },
        ],
        [client, intl, showSuccess],
    );

    if (error) {
        throw error;
    }
    const rows = (data ?? previousData)?.libraries ?? [];

    if (data && rows.length === 0) {
        return (
            <EmptyState
                icon={<Video />}
                title={<FormattedMessage id="library.empty.title" defaultMessage="No libraries yet" />}
                description={
                    <FormattedMessage
                        id="library.empty.description"
                        defaultMessage="A library is a folder with movies, series or anime. Kodiac scans it and loads the metadata."
                    />
                }
                action={<AddLibraryButton onClick={onAdd} />}
            />
        );
    }

    return (
        <DataGrid
            {...dataGridProps}
            rows={rows}
            columns={columns}
            loading={loading && rows.length === 0}
            showToolbar
            slots={{ toolbar: LibrariesGridToolbar as GridSlotsComponent["toolbar"] }}
            slotProps={{ toolbar: { onAdd } as LibrariesGridToolbarProps }}
            onRowClick={({ row }) => stackSwitchApi.activatePage("library", row.id)}
        />
    );
}
