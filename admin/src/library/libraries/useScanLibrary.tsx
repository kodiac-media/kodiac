import { gql, useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { FormattedMessage } from "react-intl";

import { libraryScanStateFragment } from "../enums/LibraryScanProgress";
import type { GQLScanLibraryMutation, GQLScanLibraryMutationVariables } from "./useScanLibrary.generated";

const scanLibraryMutation = gql`
    mutation ScanLibrary($id: ID!) {
        scanLibrary(id: $id) {
            id
            ...LibraryScanState
        }
    }
    ${libraryScanStateFragment}
`;

export function useScanLibrary({ id, name }: { id: string; name: string }) {
    const { showError } = useFeedbackSnackbar();
    const [scan, { loading }] = useMutation<GQLScanLibraryMutation, GQLScanLibraryMutationVariables>(scanLibraryMutation, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        onError: (error) =>
            showError(
                <FormattedMessage id="library.scanNotStarted" defaultMessage="Scan of “{name}” could not be started" values={{ name }} />,
                error,
            ),
    });
    return { scan: () => scan(), loading };
}
