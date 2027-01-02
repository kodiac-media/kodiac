import { gql, useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { FormattedMessage } from "react-intl";

import { fileProblemsFragment } from "./FileProblems";
import type { GQLUpdateIgnoredFileProblemsMutation, GQLUpdateIgnoredFileProblemsMutationVariables } from "./useIgnoreFileProblems.generated";

const updateIgnoredFileProblemsMutation = gql`
    mutation UpdateIgnoredFileProblems($id: ID!, $isIgnored: Boolean!) {
        updateIgnoredFileProblems(id: $id, isIgnored: $isIgnored) {
            id
            ...FileProblems
        }
    }
    ${fileProblemsFragment}
`;

/** Hides or shows the warnings about the files of a title. */
export function useIgnoreFileProblems() {
    const { showSuccess, showError } = useFeedbackSnackbar();
    const [update] = useMutation<GQLUpdateIgnoredFileProblemsMutation, GQLUpdateIgnoredFileProblemsMutationVariables>(
        updateIgnoredFileProblemsMutation,
        { context: LocalErrorScopeApolloContext },
    );

    return async ({ id, name }: { id: string; name: string }, isIgnored: boolean) => {
        try {
            await update({ variables: { id, isIgnored } });
            if (isIgnored) {
                showSuccess(
                    <FormattedMessage
                        id="library.fileProblems.ignored"
                        defaultMessage="Warning about “{name}” hidden. “More actions” shows it again."
                        values={{ name }}
                    />,
                );
            }
        } catch (error) {
            showError(
                <FormattedMessage id="library.fileProblems.failed" defaultMessage="Warning about “{name}” could not be changed" values={{ name }} />,
                error,
            );
        }
    };
}
