import { gql, useQuery } from "@apollo/client";
import {
    Button,
    FullHeightContent,
    Loading,
    LocalErrorScopeApolloContext,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    SaveBoundarySaveButton,
    StackMainContent,
    StackPage,
    StackPageTitle,
    StackSwitch,
} from "@dextinity/admin";
import { Play } from "@dextinity/admin-icons";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import type { GQLTaskName } from "@src/graphql.generated";
import { FormattedMessage } from "react-intl";
import { useLocation } from "react-router-dom";

import { TaskName } from "./enums/TaskName";
import { TaskStatusChip } from "./enums/TaskStatusChip";
import { taskFragment } from "./taskFragment";
import type { GQLTaskPageQuery, GQLTaskPageQueryVariables } from "./TaskPage.generated";
import { TaskRunPage } from "./TaskRunPage";
import { TaskRuns } from "./TaskRuns";
import { TaskScheduleForm } from "./TaskScheduleForm";
import { useStartTask } from "./useStartTask";

const POLL_INTERVAL_MS = 2000;
const SETTINGS_PATH = "/settings";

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
    const isSettingsTab = useLocation().pathname.endsWith(SETTINGS_PATH);
    const task = data?.task;

    // `StackSwitch` is also rendered while loading. Otherwise the way back from a run does not work after a reload.
    return (
        <StackPageTitle title={<TaskName value={name} />}>
            <StackSwitch>
                <StackPage name="overview">
                    <SaveBoundary>
                        <PageHeader
                            title={<TaskName value={name} />}
                            status={task && <TaskStatusChip name={name} status={task.status} />}
                            actions={
                                isSettingsTab ? (
                                    <SaveBoundarySaveButton />
                                ) : (
                                    <Button startIcon={<Play />} disabled={!task || isStarting || task.status === "running"} onClick={start}>
                                        <FormattedMessage id="tasks.start" defaultMessage="Start now" />
                                    </Button>
                                )
                            }
                        />
                        <StackMainContent>
                            {task ? (
                                <RouterTabs>
                                    <RouterTab path="" label={<FormattedMessage id="tasks.taskPage.runs" defaultMessage="Runs" />}>
                                        <FullHeightContent>
                                            <TaskRuns name={name} />
                                        </FullHeightContent>
                                    </RouterTab>
                                    <RouterTab
                                        forceRender
                                        path={SETTINGS_PATH}
                                        label={<FormattedMessage id="tasks.taskPage.settings" defaultMessage="Settings" />}
                                    >
                                        <TaskScheduleForm task={task} />
                                    </RouterTab>
                                </RouterTabs>
                            ) : error ? (
                                <QueryError error={error} onRetry={() => refetch()} />
                            ) : (
                                <Loading behavior="fillPageHeight" />
                            )}
                        </StackMainContent>
                    </SaveBoundary>
                </StackPage>
                <StackPage name="run">{(id) => <TaskRunPage id={id} />}</StackPage>
            </StackSwitch>
        </StackPageTitle>
    );
}
