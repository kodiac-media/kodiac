import { gql, useQuery } from "@apollo/client";
import { Button, type GridColDef, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DataGrid } from "@mui/x-data-grid";
import { MonospaceText } from "@src/common/MonospaceText";
import { QueryError } from "@src/common/QueryError";
import { useMemo, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { AssignFileDialog } from "../AssignFileDialog";
import { MediaFileProblem } from "../enums/MediaFileProblem";
import type { GQLProblemFilesGridItemFragment, GQLProblemFilesGridQuery, GQLProblemFilesGridQueryVariables } from "./ProblemFilesGrid.generated";

const problemFilesQuery = gql`
    query ProblemFilesGrid($libraryId: ID!) {
        library(id: $libraryId) {
            id
            problemFiles {
                ...ProblemFilesGridItem
            }
        }
    }
    fragment ProblemFilesGridItem on MediaFile {
        id
        path
        problem
    }
`;

export function ProblemFilesGrid({ libraryId }: { libraryId: string }) {
    const intl = useIntl();
    const { data, loading, error, refetch } = useQuery<GQLProblemFilesGridQuery, GQLProblemFilesGridQueryVariables>(problemFilesQuery, {
        variables: { libraryId },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
    });

    const [assignedFileId, setAssignedFileId] = useState<string>();

    const columns = useMemo<GridColDef<GQLProblemFilesGridItemFragment>[]>(
        () => [
            {
                field: "path",
                headerName: intl.formatMessage({ id: "library.mediaFile.path", defaultMessage: "File" }),
                renderCell: ({ row }) => <MonospaceText>{row.path}</MonospaceText>,
                flex: 2,
            },
            {
                field: "problem",
                headerName: intl.formatMessage({ id: "library.mediaFile.problem", defaultMessage: "Problem" }),
                renderCell: ({ row }) => row.problem && <MediaFileProblem value={row.problem} />,
                flex: 1,
            },
            {
                field: "actions",
                headerName: "",
                sortable: false,
                align: "right",
                width: 130,
                renderCell: ({ row }) =>
                    row.problem === "notRecognized" && (
                        <Button size="small" variant="outlined" onClick={() => setAssignedFileId(row.id)}>
                            <FormattedMessage id="library.problemFiles.assign" defaultMessage="Assign" />
                        </Button>
                    ),
            },
        ],
        [intl],
    );

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }

    return (
        <>
            <DataGrid
                rows={data?.library.problemFiles ?? []}
                columns={columns}
                loading={loading}
                getRowHeight={() => "auto"}
                sx={{
                    "& .MuiDataGrid-cell": {
                        display: "flex",
                        alignItems: "center",
                        minHeight: 52,
                        paddingBlock: 2,
                        whiteSpace: "normal",
                        overflowWrap: "anywhere",
                    },
                }}
                disableColumnFilter
                disableRowSelectionOnClick
            />
            {assignedFileId && <AssignFileDialog fileId={assignedFileId} libraryId={libraryId} onClose={() => setAssignedFileId(undefined)} />}
        </>
    );
}
