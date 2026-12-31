import { gql, useQuery } from "@apollo/client";
import {
    Button,
    Loading,
    LocalErrorScopeApolloContext,
    SaveBoundary,
    SaveBoundarySaveButton,
    StackMainContent,
    StackPageTitle,
} from "@dextinity/admin";
import { Play } from "@dextinity/admin-icons";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import type { GQLTaskName } from "@src/graphql.generated";
import { FormattedMessage } from "react-intl";

import { TaskName } from "./enums/TaskName";
import { TaskStatusChip } from "./enums/TaskStatusChip";
import { taskFragment } from "./taskFragment";
import type { GQLTaskPageQuery, GQLTaskPageQueryVariables } from "./TaskPage.generated";
import { TaskScheduleForm } from "./TaskScheduleForm";
import { useStartTask } from "./useStartTask";

const POLL_INTERVAL_MS = 2000;

const taskPageQuery = gql`
    query TaskPage($name: TaskName!) {
        task(name: $name) {
            ...TaskItem
        }
    }
    ${taskFragment}
`;

export function TaskPage({ name }: { name: GQLTaskName }) {
    const { data, error, refetch } = useQuery<GQLTaskPageQuery, GQLTaskPageQueryVariables>(taskPageQuery, {
        variables: { name },
        context: LocalErrorScopeApolloContext,
        pollInterval: POLL_INTERVAL_MS,
        fetchPolicy: "cache-and-network",
    });
    const { start, loading: isStarting } = useStartTask(name);
    const task = data?.task;

    return (
        <StackPageTitle title={<TaskName value={name} />}>
            <SaveBoundary>
                <PageHeader
                    title={<TaskName value={name} />}
                    status={task && <TaskStatusChip name={name} status={task.status} />}
                    actions={
                        <>
                            <Button
                                variant="secondary"
                                startIcon={<Play />}
                                disabled={!task || isStarting || task.status === "running"}
                                onClick={start}
                            >
                                <FormattedMessage id="tasks.start" defaultMessage="Start now" />
                            </Button>
                            <SaveBoundarySaveButton />
                        </>
                    }
                />
                <StackMainContent>
                    {task ? (
                        <TaskScheduleForm task={task} />
                    ) : error ? (
                        <QueryError error={error} onRetry={() => refetch()} />
                    ) : (
                        <Loading behavior="fillPageHeight" />
                    )}
                </StackMainContent>
            </SaveBoundary>
        </StackPageTitle>
    );
}
