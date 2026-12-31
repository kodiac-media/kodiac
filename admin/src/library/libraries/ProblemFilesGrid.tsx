import { gql, useQuery } from "@apollo/client";
import type { GridColDef } from "@dextinity/admin";
import { DataGrid } from "@mui/x-data-grid";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { MonospaceText } from "@src/common/MonospaceText";
import type { GQLMediaFileProblem } from "@src/graphql.generated";
import { useMemo } from "react";
import { defineMessage, useIntl } from "react-intl";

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

const { Component: MediaFileProblem } = createTranslatableEnum<GQLMediaFileProblem>({
    notRecognized: defineMessage({
        id: "library.mediaFileProblem.notRecognized",
        defaultMessage: "No title or episode number found in the path",
    }),
    unreadable: defineMessage({ id: "library.mediaFileProblem.unreadable", defaultMessage: "The file is damaged or not a video" }),
});

export function ProblemFilesGrid({ libraryId }: { libraryId: string }) {
    const intl = useIntl();
    const { data, loading, error } = useQuery<GQLProblemFilesGridQuery, GQLProblemFilesGridQueryVariables>(problemFilesQuery, {
        variables: { libraryId },
        fetchPolicy: "cache-and-network",
    });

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
        ],
        [intl],
    );

    if (error) {
        throw error;
    }

    return <DataGrid rows={data?.library.problemFiles ?? []} columns={columns} loading={loading} disableColumnFilter disableRowSelectionOnClick />;
}
