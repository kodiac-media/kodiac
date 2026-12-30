import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { Alert, Button, FieldSet, FinalForm, Loading, TextField, useFormApiRef } from "@dextinity/admin";
import { Delete } from "@dextinity/admin-icons";
import { Link } from "@mui/material";
import type { GQLMetadataSettingsMutationErrorCode } from "@src/graphql.generated";
import { FORM_ERROR, type FormApi } from "final-form";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import type {
    GQLMetadataSettingsQuery,
    GQLMetadataSettingsQueryVariables,
    GQLUpdateMetadataSettingsMutation,
    GQLUpdateMetadataSettingsMutationVariables,
} from "./MetadataSettingsForm.generated";

const TMDB_API_SETTINGS_URL = "https://www.themoviedb.org/settings/api";

const metadataSettingsQuery = gql`
    query MetadataSettings {
        metadataSettings {
            hasTmdbAccessToken
        }
    }
`;

const updateMetadataSettingsMutation = gql`
    mutation UpdateMetadataSettings($input: MetadataSettingsInput!) {
        updateMetadataSettings(input: $input) {
            errors {
                code
                field
            }
        }
    }
`;

const submissionErrorMessages: Record<GQLMetadataSettingsMutationErrorCode, ReactNode> = {
    tokenRejected: (
        <FormattedMessage
            id="settings.metadata.error.tokenRejected"
            defaultMessage="TMDB rejected this token. Use the long “API Read Access Token”, not the “API Key”."
        />
    ),
    tmdbUnavailable: (
        <FormattedMessage
            id="settings.metadata.error.tmdbUnavailable"
            defaultMessage="The token was not saved, because the server cannot reach TMDB to check it."
        />
    ),
};

interface FormValues {
    tmdbAccessToken?: string;
}

export function MetadataSettingsForm() {
    const client = useApolloClient();
    const formApiRef = useFormApiRef<FormValues>();
    const { data, error } = useQuery<GQLMetadataSettingsQuery, GQLMetadataSettingsQueryVariables>(metadataSettingsQuery);
    const [updateSettings, { loading: isSaving }] = useMutation<GQLUpdateMetadataSettingsMutation, GQLUpdateMetadataSettingsMutationVariables>(
        updateMetadataSettingsMutation,
        { refetchQueries: [metadataSettingsQuery], awaitRefetchQueries: true },
    );

    const saveToken = async (tmdbAccessToken: string | null) => {
        const { data } = await updateSettings({ variables: { input: { tmdbAccessToken } } });
        client.cache.evict({ id: "ROOT_QUERY", fieldName: "isMetadataSourceConfigured" });
        return data?.updateMetadataSettings.errors ?? [];
    };

    const handleSubmit = async ({ tmdbAccessToken }: FormValues, form: FormApi<FormValues>) => {
        const errors = await saveToken(tmdbAccessToken ?? null);
        if (errors.length > 0) {
            return Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]]));
        }
        // The saved token is not shown. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize({}));
    };

    if (error) {
        throw error;
    }
    if (!data) {
        return <Loading behavior="fillPageHeight" />;
    }
    const { hasTmdbAccessToken } = data.metadataSettings;

    return (
        <FinalForm<FormValues> apiRef={formApiRef} onSubmit={handleSubmit} mode="edit" subscription={{}}>
            {() => (
                <FieldSet
                    initiallyExpanded
                    title={<FormattedMessage id="settings.metadata.title" defaultMessage="Metadata" />}
                    supportText={<FormattedMessage id="settings.metadata.description" defaultMessage="Source of titles, descriptions and posters" />}
                >
                    <Alert
                        severity={hasTmdbAccessToken ? "success" : "warning"}
                        sx={{ marginBottom: 4 }}
                        action={
                            hasTmdbAccessToken && (
                                <Button variant="textDark" startIcon={<Delete />} disabled={isSaving} onClick={() => saveToken(null)}>
                                    <FormattedMessage id="settings.metadata.removeToken" defaultMessage="Remove" />
                                </Button>
                            )
                        }
                    >
                        {hasTmdbAccessToken ? (
                            <FormattedMessage id="settings.metadata.tokenSaved" defaultMessage="An access token for TMDB is saved." />
                        ) : (
                            <FormattedMessage
                                id="settings.metadata.tokenMissing"
                                defaultMessage="Without an access token for TMDB, Kodiac only shows the names from the file paths."
                            />
                        )}
                    </Alert>
                    <TextField
                        fullWidth
                        variant="horizontal"
                        name="tmdbAccessToken"
                        type="password"
                        autoComplete="new-password"
                        label={<FormattedMessage id="settings.metadata.tmdbAccessToken" defaultMessage="Access token for TMDB" />}
                        helperText={
                            <FormattedMessage
                                id="settings.metadata.tmdbAccessToken.helperText"
                                defaultMessage="The “API Read Access Token” from your <link>TMDB account</link>. It is not shown again after saving. Saving starts a scan of all libraries."
                                values={{
                                    link: (chunks) => (
                                        <Link key="link" href={TMDB_API_SETTINGS_URL} target="_blank" rel="noreferrer">
                                            {chunks}
                                        </Link>
                                    ),
                                }}
                            />
                        }
                    />
                </FieldSet>
            )}
        </FinalForm>
    );
}
