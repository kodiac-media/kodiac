import { Alert, type AlertProps, Button } from "@dextinity/admin";
import { useContentScope, useUserPermissionCheck } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";
import { Link } from "react-router-dom";

export function MetadataSourceMissingAlert({ sx }: Pick<AlertProps, "sx">) {
    const { match } = useContentScope();
    const isAllowed = useUserPermissionCheck();

    return (
        <Alert
            severity="warning"
            sx={sx}
            action={
                isAllowed("settings") && (
                    <Button variant="textDark" component={Link} to={`${match.url}/settings`}>
                        <FormattedMessage id="library.metadataSourceMissing.openSettings" defaultMessage="Open settings" />
                    </Button>
                )
            }
        >
            <FormattedMessage
                id="library.metadataSourceMissing"
                defaultMessage="Names, descriptions and posters are not loaded, because the access token for TMDB is missing."
            />
        </Alert>
    );
}
