import { useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { FormattedMessage } from "react-intl";

import { refreshTitleMutation } from "./titleMetadata";
import type { GQLRefreshTitleMutation, GQLRefreshTitleMutationVariables } from "./titleMetadata.generated";

interface Title {
    id: string;
    name: string;
    metadataLoadedAt: string | null;
}

export function useRefreshTitle({ onRefreshed }: { onRefreshed: () => void }) {
    const { language } = useAdminLanguage();
    const { showSuccess, showError, showFailure } = useFeedbackSnackbar();
    const [refresh] = useMutation<GQLRefreshTitleMutation, GQLRefreshTitleMutationVariables>(refreshTitleMutation, {
        context: LocalErrorScopeApolloContext,
    });

    return async ({ id, name, metadataLoadedAt }: Title) => {
        const failureMessage = (
            <FormattedMessage id="library.refreshTitle.failed" defaultMessage="Metadata of “{name}” could not be loaded" values={{ name }} />
        );
        try {
            const { data } = await refresh({ variables: { id, language } });
            onRefreshed();
            const title = data?.refreshTitle;
            if (title?.metadataStatus === "notFound") {
                showFailure(failureMessage, <FormattedMessage id="library.refreshTitle.notFound" defaultMessage="TMDB has no matching entry." />);
            } else if (!title?.metadataLoadedAt || title.metadataLoadedAt === metadataLoadedAt) {
                // The API keeps the previous metadata if TMDB fails, so only the date tells whether it was loaded
                showFailure(
                    failureMessage,
                    <FormattedMessage id="library.titleMatch.error" defaultMessage="TMDB cannot be reached or rejected the access token." />,
                );
            } else {
                showSuccess(<FormattedMessage id="library.refreshTitle.done" defaultMessage="Metadata of “{name}” reloaded" values={{ name }} />);
            }
        } catch (error) {
            showError(failureMessage, error);
        }
    };
}
