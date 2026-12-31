import { gql, useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import type { GQLTaskName } from "@src/graphql.generated";
import { FormattedMessage } from "react-intl";

import { TaskName } from "./enums/TaskName";
import { taskFragment } from "./taskFragment";
import type { GQLStartTaskMutation, GQLStartTaskMutationVariables } from "./useStartTask.generated";

const startTaskMutation = gql`
    mutation StartTask($name: TaskName!) {
        startTask(name: $name) {
            ...TaskItem
        }
    }
    ${taskFragment}
`;

export function useStartTask(name: GQLTaskName) {
    const { showSuccess, showError } = useFeedbackSnackbar();
    const taskName = <TaskName key="name" value={name} />;
    const [start, { loading }] = useMutation<GQLStartTaskMutation, GQLStartTaskMutationVariables>(startTaskMutation, {
        variables: { name },
        context: LocalErrorScopeApolloContext,
        onCompleted: () => showSuccess(<FormattedMessage id="tasks.started" defaultMessage="Task “{name}” started" values={{ name: taskName }} />),
        onError: (error) =>
            showError(
                <FormattedMessage id="tasks.notStarted" defaultMessage="Task “{name}” could not be started" values={{ name: taskName }} />,
                error,
            ),
    });
    return { start: () => start(), loading };
}
