import { gql, useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { FormattedMessage } from "react-intl";

import { libraryScanStateFragment } from "../enums/LibraryScanProgress";
import type { GQLStopLibraryScanMutation, GQLStopLibraryScanMutationVariables } from "./useStopLibraryScan.generated";

const stopLibraryScanMutation = gql`
    mutation StopLibraryScan($id: ID!) {
        stopLibraryScan(id: $id) {
            id
            ...LibraryScanState
        }
    }
    ${libraryScanStateFragment}
`;

/** The status shows when the scan has stopped, so there is only a snackbar for errors. */
export function useStopLibraryScan({ id, name }: { id: string; name: string }) {
    const { showError } = useFeedbackSnackbar();
    const [stop, { loading }] = useMutation<GQLStopLibraryScanMutation, GQLStopLibraryScanMutationVariables>(stopLibraryScanMutation, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        onError: (error) =>
            showError(
                <FormattedMessage id="library.scanNotStopped" defaultMessage="Scan of “{name}” could not be stopped" values={{ name }} />,
                error,
            ),
    });
    return { stop: () => stop(), loading };
}
