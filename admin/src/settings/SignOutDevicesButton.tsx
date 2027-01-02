import { gql, useMutation } from "@apollo/client";
import { Button, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { FormattedMessage } from "react-intl";

import type { GQLSignOutJellyfinDevicesMutation, GQLSignOutJellyfinDevicesMutationVariables } from "./SignOutDevicesButton.generated";

const signOutDevicesMutation = gql`
    mutation SignOutJellyfinDevices {
        signOutJellyfinDevices
    }
`;

interface SignOutDevicesButtonProps {
    deviceCount: number;
}

export function SignOutDevicesButton({ deviceCount }: SignOutDevicesButtonProps) {
    const { showSuccess, showError } = useFeedbackSnackbar();
    const [signOut, { loading }] = useMutation<GQLSignOutJellyfinDevicesMutation, GQLSignOutJellyfinDevicesMutationVariables>(
        signOutDevicesMutation,
        { refetchQueries: ["SettingsPage"], awaitRefetchQueries: true, context: LocalErrorScopeApolloContext },
    );

    const handleClick = async () => {
        try {
            await signOut();
            showSuccess(<FormattedMessage id="settings.jellyfin.signOut.success" defaultMessage="All Jellyfin apps signed out" />);
        } catch (error) {
            showError(<FormattedMessage id="settings.jellyfin.signOut.error" defaultMessage="The Jellyfin apps could not be signed out" />, error);
        }
    };

    return (
        <Button variant="textDark" loading={loading} onClick={handleClick}>
            <FormattedMessage
                id="settings.jellyfin.signOut"
                defaultMessage="{count, plural, one {Sign out # device} other {Sign out # devices}}"
                values={{ count: deviceCount }}
            />
        </Button>
    );
}
