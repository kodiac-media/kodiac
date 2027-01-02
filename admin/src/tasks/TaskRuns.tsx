import { gql, useQuery } from "@apollo/client";
import { type GridColDef, LocalErrorScopeApolloContext, useStackSwitchApi } from "@dextinity/admin";
import { Time } from "@dextinity/admin-icons";
import { styled } from "@mui/material/styles";
import { DataGrid } from "@mui/x-data-grid";
import { EmptyState } from "@src/common/EmptyState";
import { OpenRowAction } from "@src/common/OpenRowAction";
import { QueryError } from "@src/common/QueryError";
import type { GQLTaskName } from "@src/graphql.generated";
import { useMemo } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { taskSkipReasonFragment, TaskStatusChip } from "./enums/TaskStatusChip";
import type { GQLTaskRunItemFragment, GQLTaskRunsQuery, GQLTaskRunsQueryVariables } from "./TaskRuns.generated";

const POLL_INTERVAL_MS = 2000;

const taskRunsQuery = gql`
    query TaskRuns($name: TaskName!) {
        task(name: $name) {
            name
            runs {
                ...TaskRunItem
            }
        }
    }
    fragment TaskRunItem on TaskRun {
        id
        isManual
        libraryName
        status
        skipReason {
            ...TaskSkipReason
        }
        startedAt
        finishedAt
        problemCount
    }
    ${taskSkipReasonFragment}
`;

export function TaskRuns({ name }: { name: GQLTaskName }) {
    const intl = useIntl();
    const stackSwitchApi = useStackSwitchApi();
    const { data, loading, error, refetch } = useQuery<GQLTaskRunsQuery, GQLTaskRunsQueryVariables>(taskRunsQuery, {
        variables: { name },
        context: LocalErrorScopeApolloContext,
        pollInterval: POLL_INTERVAL_MS,
        fetchPolicy: "cache-and-network",
    });

    const columns = useMemo<GridColDef<GQLTaskRunItemFragment>[]>(
        () => [
            {
                field: "startedAt",
                headerName: intl.formatMessage({ id: "tasks.taskRuns.startedAt", defaultMessage: "Start" }),
                flex: 1,
                minWidth: 190,
                renderCell: ({ row }) => intl.formatDate(row.startedAt, { dateStyle: "medium", timeStyle: "medium" }),
            },
            ...(name === "scanLibraries"
                ? [
                      {
                          field: "libraryName",
                          headerName: intl.formatMessage({ id: "tasks.taskRuns.library", defaultMessage: "Library" }),
                          flex: 1,
                          minWidth: 140,
                          renderCell: ({ row }: { row: GQLTaskRunItemFragment }) =>
                              row.libraryName ?? <FormattedMessage id="tasks.taskRuns.allLibraries" defaultMessage="All" />,
                      },
                  ]
                : []),
            {
                field: "isManual",
                headerName: intl.formatMessage({ id: "tasks.taskRuns.trigger", defaultMessage: "Trigger" }),
                width: 160,
                renderCell: ({ row }) =>
                    row.isManual ? (
                        <FormattedMessage id="tasks.taskRuns.trigger.manual" defaultMessage="By hand" />
                    ) : (
                        <FormattedMessage id="tasks.taskRuns.trigger.schedule" defaultMessage="Schedule" />
                    ),
            },
            {
                field: "finishedAt",
                headerName: intl.formatMessage({ id: "tasks.taskRuns.duration", defaultMessage: "Duration" }),
                width: 140,
                renderCell: ({ row }) => (row.finishedAt ? <Duration start={row.startedAt} end={row.finishedAt} /> : "–"),
            },
            {
                field: "status",
                display: "flex",
                headerName: intl.formatMessage({ id: "tasks.status", defaultMessage: "Status" }),
                width: 180,
                renderCell: ({ row }) => (
                    <TaskStatusChip name={name} status={row.status} skipReason={row.skipReason} problemCount={row.problemCount} />
                ),
            },
            {
                field: "actions",
                headerName: "",
                type: "actions",
                align: "right",
                width: 60,
                renderCell: ({ row }) => <OpenRowAction pageName="run" id={row.id} />,
            },
        ],
        [intl, name],
    );

    if (error && !data) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (data?.task.runs.length === 0) {
        return (
            <EmptyState
                icon={<Time />}
                title={<FormattedMessage id="tasks.taskRuns.empty.title" defaultMessage="No runs yet" />}
                description={
                    <FormattedMessage
                        id="tasks.taskRuns.empty.description"
                        defaultMessage="After the first start, the log of the run is available here."
                    />
                }
            />
        );
    }

    return (
        <Grid
            rows={data?.task.runs ?? []}
            columns={columns}
            loading={loading && !data}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            pageSizeOptions={[25, 50, 100]}
            disableColumnFilter
            disableColumnMenu
            disableColumnSorting
            disableRowSelectionOnClick
            onRowClick={({ row }) => stackSwitchApi.activatePage("run", row.id)}
        />
    );
}

function Duration({ start, end }: { start: string; end: string }) {
    const seconds = Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000));
    return seconds < 60 ? (
        <FormattedMessage id="tasks.duration.seconds" defaultMessage="{seconds} s" values={{ seconds }} />
    ) : (
        <FormattedMessage
            id="tasks.duration.minutes"
            defaultMessage="{minutes} min {seconds} s"
            values={{ minutes: Math.floor(seconds / 60), seconds: seconds % 60 }}
        />
    );
}

const Grid = styled(DataGrid<GQLTaskRunItemFragment>)({
    "& .MuiDataGrid-row": { cursor: "pointer" },
});
