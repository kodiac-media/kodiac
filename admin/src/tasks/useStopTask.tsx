import { gql, useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import type { GQLTaskName } from "@src/graphql.generated";
import { FormattedMessage } from "react-intl";

import { TaskName } from "./enums/TaskName";
import { taskFragment } from "./taskFragment";
import type { GQLStopTaskMutation, GQLStopTaskMutationVariables } from "./useStopTask.generated";

const stopTaskMutation = gql`
    mutation StopTask($name: TaskName!) {
        stopTask(name: $name) {
            ...TaskItem
        }
    }
    ${taskFragment}
`;

/** The status shows when the task has stopped, so there is only a snackbar for errors. */
export function useStopTask(name: GQLTaskName) {
    const { showError } = useFeedbackSnackbar();
    const taskName = <TaskName key="name" value={name} />;
    const [stop, { loading }] = useMutation<GQLStopTaskMutation, GQLStopTaskMutationVariables>(stopTaskMutation, {
        variables: { name },
        context: LocalErrorScopeApolloContext,
        onError: (error) =>
            showError(
                <FormattedMessage id="tasks.notStopped" defaultMessage="Task “{name}” could not be stopped" values={{ name: taskName }} />,
                error,
            ),
    });
    return { stop: () => stop(), loading };
}
