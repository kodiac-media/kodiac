import { gql, useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import type {
    GQLRemoveDefaultSubtitleMutation,
    GQLRemoveDefaultSubtitleMutationVariables,
    GQLSetDefaultTrackMutation,
    GQLSetDefaultTrackMutationVariables,
    GQLSetTrackHiddenMutation,
    GQLSetTrackHiddenMutationVariables,
} from "./useTrackActions.generated";

const trackSettingsFragment = gql`
    fragment TrackSettings on MediaFile {
        id
        audioStreams {
            index
            isDefault
            isHidden
        }
        subtitleStreams {
            index
            isDefault
            isHidden
        }
    }
`;

const setDefaultTrackMutation = gql`
    mutation SetDefaultTrack($fileId: ID!, $index: Int!) {
        setDefaultTrack(fileId: $fileId, index: $index) {
            ...TrackSettings
        }
    }
    ${trackSettingsFragment}
`;

const removeDefaultSubtitleMutation = gql`
    mutation RemoveDefaultSubtitle($fileId: ID!) {
        removeDefaultSubtitle(fileId: $fileId) {
            ...TrackSettings
        }
    }
    ${trackSettingsFragment}
`;

const setTrackHiddenMutation = gql`
    mutation SetTrackHidden($fileId: ID!, $index: Int!, $isHidden: Boolean!) {
        setTrackHidden(fileId: $fileId, index: $index, isHidden: $isHidden) {
            ...TrackSettings
        }
    }
    ${trackSettingsFragment}
`;

/** `name` is the name of the track for the snackbar. */
export function useTrackActions({ fileId, index, name }: { fileId: string; index: number; name: ReactNode }) {
    const { showSuccess, showError } = useFeedbackSnackbar();
    const options = { context: LocalErrorScopeApolloContext };
    const [setDefault] = useMutation<GQLSetDefaultTrackMutation, GQLSetDefaultTrackMutationVariables>(setDefaultTrackMutation, options);
    const [removeDefault] = useMutation<GQLRemoveDefaultSubtitleMutation, GQLRemoveDefaultSubtitleMutationVariables>(
        removeDefaultSubtitleMutation,
        options,
    );
    const [setHidden] = useMutation<GQLSetTrackHiddenMutation, GQLSetTrackHiddenMutationVariables>(setTrackHiddenMutation, options);

    const run = async (action: () => Promise<unknown>, successMessage: ReactNode) => {
        try {
            await action();
            showSuccess(successMessage);
        } catch (error) {
            showError(
                <FormattedMessage id="library.trackActions.failed" defaultMessage="Track “{name}” could not be changed" values={{ name }} />,
                error,
            );
        }
    };

    return {
        makeDefault: () =>
            run(
                () => setDefault({ variables: { fileId, index } }),
                <FormattedMessage id="library.trackActions.madeDefault" defaultMessage="Track “{name}” is now the default" values={{ name }} />,
            ),
        removeDefaultSubtitle: () =>
            run(
                () => removeDefault({ variables: { fileId } }),
                <FormattedMessage
                    id="library.trackActions.removedDefault"
                    defaultMessage="Track “{name}” is no longer the default"
                    values={{ name }}
                />,
            ),
        hide: () =>
            run(
                () => setHidden({ variables: { fileId, index, isHidden: true } }),
                <FormattedMessage id="library.trackActions.hidden" defaultMessage="Track “{name}” hidden in the player" values={{ name }} />,
            ),
        show: () =>
            run(
                () => setHidden({ variables: { fileId, index, isHidden: false } }),
                <FormattedMessage id="library.trackActions.shown" defaultMessage="Track “{name}” shown in the player" values={{ name }} />,
            ),
    };
}
