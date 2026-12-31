import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { CheckboxField, FieldSet, FinalForm, Loading, useFormApiRef } from "@dextinity/admin";
import { Link } from "@mui/material";
import { InfoTooltip } from "@src/common/InfoTooltip";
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
            storeImages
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
    storeImages: boolean;
}

function getFormValues({ hasTmdbAccessToken, storeImages }: GQLMetadataSettingsQuery["metadataSettings"]): FormValues {
    return { storeImages, ...(hasTmdbAccessToken ? { tmdbAccessToken: SAVED_SECRET } : {}) };
}

export function MetadataSettingsForm() {
    const client = useApolloClient();
    const formApiRef = useFormApiRef<FormValues>();
    const { data, error } = useQuery<GQLMetadataSettingsQuery, GQLMetadataSettingsQueryVariables>(metadataSettingsQuery);
    const [updateSettings] = useMutation<GQLUpdateMetadataSettingsMutation, GQLUpdateMetadataSettingsMutationVariables>(
        updateMetadataSettingsMutation,
        { refetchQueries: [metadataSettingsQuery], awaitRefetchQueries: true },
    );

    const initialValues = useMemo<FormValues | undefined>(() => (data ? getFormValues(data.metadataSettings) : undefined), [data]);

    const handleSubmit = async ({ tmdbAccessToken, storeImages }: FormValues, form: FormApi<FormValues>) => {
        const { data } = await updateSettings({
            variables: {
                input: { storeImages, ...(tmdbAccessToken === SAVED_SECRET ? {} : { tmdbAccessToken: tmdbAccessToken ?? null }) },
            },
        });
        client.cache.evict({ id: "ROOT_QUERY", fieldName: "isMetadataSourceConfigured" });
        const errors = data?.updateMetadataSettings.errors ?? [];
        if (errors.length > 0) {
            return Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]]));
        }
        // Hides the new token. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues({ hasTmdbAccessToken: Boolean(tmdbAccessToken), storeImages })));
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
                    title={
                        <>
                            <FormattedMessage id="settings.metadata.title" defaultMessage="Metadata" />
                            <InfoTooltip>
                                <FormattedMessage
                                    id="settings.metadata.info"
                                    defaultMessage="Names, descriptions and images of titles come from TMDB."
                                />
                            </InfoTooltip>
                        </>
                    }
                >
                    <SecretField
                        name="tmdbAccessToken"
                        label={<FormattedMessage id="settings.metadata.tmdbAccessToken" defaultMessage="Access token for TMDB" />}
                        helperText={
                            <FormattedMessage
                                id="settings.metadata.tmdbAccessToken.helperText"
                                defaultMessage="The “API Read Access Token” from the <link>TMDB account</link>. Without it, only the names from the file paths are shown. A new token starts a scan of all libraries."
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
                    <CheckboxField
                        name="storeImages"
                        variant="horizontal"
                        fullWidth
                        fieldLabel={<FormattedMessage id="settings.metadata.images" defaultMessage="Images" />}
                        label={<FormattedMessage id="settings.metadata.storeImages" defaultMessage="Store images in Kodiac" />}
                        helperText={
                            <FormattedMessage
                                id="settings.metadata.storeImages.helperText"
                                defaultMessage="Posters and backgrounds are stored when they are first shown. They stay available when TMDB cannot be reached. If this is off, they are loaded from TMDB each time and the task “Delete unused images” deletes all stored images except uploaded ones."
                            />
                        }
                    />
                </FieldSet>
            )}
        </FinalForm>
    );
}
