import { gql, useQuery } from "@apollo/client";
import { type GridColDef, LocalErrorScopeApolloContext, Stack, StackMainContent, StackPage, StackSwitch, useStackSwitchApi } from "@dextinity/admin";
import { styled } from "@mui/material/styles";
import { DataGrid } from "@mui/x-data-grid";
import { CenteredContent } from "@src/common/CenteredContent";
import { OpenRowAction } from "@src/common/OpenRowAction";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { RelativeTime } from "@src/common/RelativeTime";
import type { GQLTaskName } from "@src/graphql.generated";
import { useMemo } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { TaskDescription, TaskName } from "./enums/TaskName";
import { TaskStatusChip } from "./enums/TaskStatusChip";
import { TaskActionsMenu } from "./TaskActionsMenu";
import { taskFragment } from "./taskFragment";
import type { GQLTaskItemFragment } from "./taskFragment.generated";
import { TaskPage } from "./TaskPage";
import { TaskSchedule } from "./TaskSchedule";
import type { GQLTasksPageQuery, GQLTasksPageQueryVariables } from "./TasksPage.generated";

const POLL_INTERVAL_MS = 2000;

const tasksPageQuery = gql`
    query TasksPage {
        tasks {
            ...TaskItem
        }
    }
    ${taskFragment}
`;

export function TasksPage() {
    return (
        <Stack topLevelTitle={<FormattedMessage id="menu.tasks" defaultMessage="Tasks" />}>
            <StackSwitch>
                <StackPage name="grid">
                    <PageHeader isTopLevel title={<FormattedMessage id="menu.tasks" defaultMessage="Tasks" />} />
                    <StackMainContent>
                        <TasksGrid />
                    </StackMainContent>
                </StackPage>
                <StackPage name="edit">{(name) => <TaskPage name={name as GQLTaskName} />}</StackPage>
            </StackSwitch>
        </Stack>
    );
}

function TasksGrid() {
    const intl = useIntl();
    const stackSwitchApi = useStackSwitchApi();
    // Also shows tasks that start on their own while the page is open
    const { data, loading, error, refetch } = useQuery<GQLTasksPageQuery, GQLTasksPageQueryVariables>(tasksPageQuery, {
        context: LocalErrorScopeApolloContext,
        pollInterval: POLL_INTERVAL_MS,
        fetchPolicy: "cache-and-network",
    });

    const columns = useMemo<GridColDef<GQLTaskItemFragment>[]>(
        () => [
            {
                field: "name",
                display: "flex",
                headerName: intl.formatMessage({ id: "tasks.name", defaultMessage: "Task" }),
                flex: 1,
                minWidth: 280,
                renderCell: ({ row }) => (
                    <Lines>
                        <div>
                            <TaskName value={row.name} />
                        </div>
                        <Description>
                            <TaskDescription value={row.name} />
                        </Description>
                    </Lines>
                ),
            },
            {
                field: "frequency",
                headerName: intl.formatMessage({ id: "tasks.schedule", defaultMessage: "Schedule" }),
                width: 180,
                renderCell: ({ row }) => <TaskSchedule task={row} />,
            },
            {
                field: "startedAt",
                headerName: intl.formatMessage({ id: "tasks.lastRun", defaultMessage: "Last run" }),
                width: 140,
                renderCell: ({ row }) => (row.startedAt ? <RelativeTime value={row.startedAt} /> : "–"),
            },
            {
                field: "nextRunAt",
                headerName: intl.formatMessage({ id: "tasks.nextRun", defaultMessage: "Next run" }),
                width: 170,
                renderCell: ({ row }) => (row.nextRunAt ? intl.formatDate(row.nextRunAt, { dateStyle: "medium", timeStyle: "short" }) : "–"),
            },
            {
                field: "status",
                display: "flex",
                headerName: intl.formatMessage({ id: "tasks.status", defaultMessage: "Status" }),
                width: 160,
                renderCell: ({ row }) => (
                    <TaskStatusChip name={row.name} status={row.status} skipReason={row.skipReason} isStopping={row.isStopping} />
                ),
            },
            {
                field: "actions",
                headerName: "",
                type: "actions",
                align: "right",
                width: 100,
                renderCell: ({ row }) => (
                    <>
                        <OpenRowAction pageName="edit" id={row.name} />
                        <TaskActionsMenu task={row} />
                    </>
                ),
            },
        ],
        [intl],
    );

    if (error && !data) {
        return (
            <CenteredContent>
                <QueryError error={error} onRetry={() => refetch()} />
            </CenteredContent>
        );
    }

    return (
        <Grid
            rows={data?.tasks ?? []}
            getRowId={({ name }) => name}
            columns={columns}
            loading={loading && !data}
            getRowHeight={() => "auto"}
            autoHeight
            hideFooter
            disableColumnFilter
            disableColumnMenu
            disableColumnSorting
            disableRowSelectionOnClick
            onRowClick={({ row }) => stackSwitchApi.activatePage("edit", row.name)}
        />
    );
}

const Grid = styled(DataGrid<GQLTaskItemFragment>)({
    "& .MuiDataGrid-row": { cursor: "pointer" },
    "&& .MuiDataGrid-cell": { display: "flex", alignItems: "center", paddingTop: 14, paddingBottom: 14 },
});

const Lines = styled("div")({
    minWidth: 0,
    lineHeight: 1.35,
    whiteSpace: "normal",
});

const Description = styled("div")(({ theme }) => ({
    color: theme.palette.text.secondary,
    fontWeight: 400,
}));
