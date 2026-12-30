import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { FieldSet, FinalForm, Loading, useFormApiRef } from "@dextinity/admin";
import { Link } from "@mui/material";
import type { GQLMetadataSettingsMutationErrorCode } from "@src/graphql.generated";
import { FORM_ERROR, type FormApi } from "final-form";
import isEqual from "lodash.isequal";
import { type ReactNode, useMemo } from "react";
import { FormattedMessage } from "react-intl";

import type {
    GQLMetadataSettingsQuery,
    GQLMetadataSettingsQueryVariables,
    GQLUpdateMetadataSettingsMutation,
    GQLUpdateMetadataSettingsMutationVariables,
} from "./MetadataSettingsForm.generated";
import { SAVED_SECRET, SecretField } from "./SecretField";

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

function getFormValues(hasTmdbAccessToken = false): FormValues {
    return hasTmdbAccessToken ? { tmdbAccessToken: SAVED_SECRET } : {};
}

export function MetadataSettingsForm() {
    const client = useApolloClient();
    const formApiRef = useFormApiRef<FormValues>();
    const { data, error } = useQuery<GQLMetadataSettingsQuery, GQLMetadataSettingsQueryVariables>(metadataSettingsQuery);
    const [updateSettings] = useMutation<GQLUpdateMetadataSettingsMutation, GQLUpdateMetadataSettingsMutationVariables>(
        updateMetadataSettingsMutation,
        { refetchQueries: [metadataSettingsQuery], awaitRefetchQueries: true },
    );

    const initialValues = useMemo<FormValues>(() => getFormValues(data?.metadataSettings.hasTmdbAccessToken), [data]);

    const handleSubmit = async ({ tmdbAccessToken }: FormValues, form: FormApi<FormValues>) => {
        const { data } = await updateSettings({ variables: { input: { tmdbAccessToken: tmdbAccessToken ?? null } } });
        client.cache.evict({ id: "ROOT_QUERY", fieldName: "isMetadataSourceConfigured" });
        const errors = data?.updateMetadataSettings.errors ?? [];
        if (errors.length > 0) {
            return Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]]));
        }
        // Hides the new token. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues(Boolean(tmdbAccessToken))));
    };

    if (error) {
        throw error;
    }
    if (!data) {
        return <Loading behavior="fillPageHeight" />;
    }

    return (
        <FinalForm<FormValues>
            apiRef={formApiRef}
            onSubmit={handleSubmit}
            mode="edit"
            initialValues={initialValues}
            initialValuesEqual={isEqual}
            subscription={{}}
        >
            {() => (
                <FieldSet
                    initiallyExpanded
                    title={<FormattedMessage id="settings.metadata.title" defaultMessage="Metadata" />}
                    supportText={<FormattedMessage id="settings.metadata.description" defaultMessage="Source of names, descriptions and posters" />}
                >
                    <SecretField
                        name="tmdbAccessToken"
                        label={<FormattedMessage id="settings.metadata.tmdbAccessToken" defaultMessage="Access token for TMDB" />}
                        helperText={
                            <FormattedMessage
                                id="settings.metadata.tmdbAccessToken.helperText"
                                defaultMessage="The “API Read Access Token” from your <link>TMDB account</link>. Without it, only the names from the file paths are shown. Saving starts a scan of all libraries."
                                values={{
                                    link: (chunks) => (
                                        <Link key="link" sx={{ fontSize: "inherit" }} href={TMDB_API_SETTINGS_URL} target="_blank" rel="noreferrer">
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
