import { gql, useQuery } from "@apollo/client";
import {
    Alert,
    DataGridToolbar,
    type GridColDef,
    GridFilterButton,
    GridToolbarQuickFilter,
    Loading,
    LocalErrorScopeApolloContext,
    StackMainContent,
    StackPageTitle,
} from "@dextinity/admin";
import { DataGrid, type GridToolbarProps } from "@mui/x-data-grid";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { useEffect, useMemo } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { TaskLogLevelChip, taskLogLevelMessages } from "./enums/TaskLogLevelChip";
import { taskSkipReasonFragment, TaskStatusChip } from "./enums/TaskStatusChip";
import { getTaskLogText } from "./taskLogText";
import type { GQLTaskLogEntryItemFragment, GQLTaskRunPageQuery, GQLTaskRunPageQueryVariables } from "./TaskRunPage.generated";

const POLL_INTERVAL_MS = 2000;

const taskRunPageQuery = gql`
    query TaskRunPage($id: ID!) {
        taskRun(id: $id) {
            id
            task
            status
            skipReason {
                ...TaskSkipReason
            }
            startedAt
            problemCount
            omittedEntryCount
            entries {
                ...TaskLogEntryItem
            }
        }
    }
    fragment TaskLogEntryItem on TaskLogEntry {
        createdAt
        level
        code
        values
    }
    ${taskSkipReasonFragment}
`;

type Row = GQLTaskLogEntryItemFragment & { id: number; text: string };

export function TaskRunPage({ id }: { id: string }) {
    const intl = useIntl();
    const { data, error, refetch, startPolling, stopPolling } = useQuery<GQLTaskRunPageQuery, GQLTaskRunPageQueryVariables>(taskRunPageQuery, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
    });
    const run = data?.taskRun;
    const isRunning = run?.status === "running";

    useEffect(() => {
        if (isRunning) {
            startPolling(POLL_INTERVAL_MS);
        }
        return stopPolling;
    }, [isRunning, startPolling, stopPolling]);

    const rows = useMemo<Row[]>(
        () => (run?.entries ?? []).map((entry, index) => ({ ...entry, id: index, text: getTaskLogText(intl, entry) })),
        [run?.entries, intl],
    );

    const title = run ? (
        intl.formatDate(run.startedAt, { dateStyle: "medium", timeStyle: "short" })
    ) : (
        <FormattedMessage id="tasks.taskRunPage.title" defaultMessage="Run" />
    );

    return (
        <StackPageTitle title={title}>
            <PageHeader
                title={title}
                status={run && <TaskStatusChip name={run.task} status={run.status} skipReason={run.skipReason} problemCount={run.problemCount} />}
            />
            <StackMainContent fullHeight>
                {run ? (
                    <TaskLogGrid rows={rows} omittedEntryCount={run.omittedEntryCount} />
                ) : (
                    <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                )}
            </StackMainContent>
        </StackPageTitle>
    );
}

function TaskLogGrid({ rows, omittedEntryCount }: { rows: Row[]; omittedEntryCount: number }) {
    const intl = useIntl();
    const columns = useMemo<GridColDef<Row>[]>(
        () => [
            {
                field: "createdAt",
                headerName: intl.formatMessage({ id: "tasks.taskRunPage.time", defaultMessage: "Time" }),
                width: 110,
                filterable: false,
                renderCell: ({ row }) => intl.formatTime(row.createdAt, { timeStyle: "medium" }),
            },
            {
                field: "level",
                type: "singleSelect",
                headerName: intl.formatMessage({ id: "tasks.taskRunPage.level", defaultMessage: "Type" }),
                width: 120,
                valueOptions: Object.entries(taskLogLevelMessages).map(([value, message]) => ({ value, label: intl.formatMessage(message) })),
                renderCell: ({ row }) => <TaskLogLevelChip level={row.level} />,
            },
            {
                field: "text",
                headerName: intl.formatMessage({ id: "tasks.taskRunPage.text", defaultMessage: "Event" }),
                flex: 1,
                minWidth: 280,
                cellClassName: "taskLogText",
            },
        ],
        [intl],
    );

    return (
        <DataGrid
            rows={rows}
            columns={columns}
            getRowHeight={() => "auto"}
            initialState={{ pagination: { paginationModel: { pageSize: 100 } } }}
            pageSizeOptions={[25, 50, 100]}
            disableColumnMenu
            disableRowSelectionOnClick
            showToolbar
            slots={{ toolbar: TaskLogToolbar }}
            slotProps={{ toolbar: { omittedEntryCount } as TaskLogToolbarProps }}
            sx={{
                "&& .MuiDataGrid-cell": { display: "flex", alignItems: "center", paddingTop: 2, paddingBottom: 2 },
                // File names can be long and have no spaces
                "& .taskLogText": { whiteSpace: "normal", overflowWrap: "anywhere", fontWeight: 400 },
            }}
        />
    );
}

interface TaskLogToolbarProps extends GridToolbarProps {
    omittedEntryCount?: number;
}

function TaskLogToolbar({ omittedEntryCount = 0 }: TaskLogToolbarProps) {
    return (
        <>
            {omittedEntryCount > 0 && (
                <Alert severity="info">
                    <FormattedMessage
                        id="tasks.taskRunPage.omittedEntries"
                        defaultMessage="{count, plural, one {# more entry was} other {# more entries were}} not saved, because the log is too long."
                        values={{ count: omittedEntryCount }}
                    />
                </Alert>
            )}
            <DataGridToolbar>
                <GridToolbarQuickFilter />
                <GridFilterButton />
            </DataGridToolbar>
        </>
    );
}
