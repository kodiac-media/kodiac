import { gql, useApolloClient, useMutation } from "@apollo/client";
import { CheckboxField, FieldSet, FinalForm, useFormApiRef } from "@dextinity/admin";
import { Link } from "@mui/material";
import { InfoTooltip } from "@src/common/InfoTooltip";
import type { GQLMetadataSettingsMutationErrorCode } from "@src/graphql.generated";
import { FORM_ERROR, type FormApi } from "final-form";
import isEqual from "lodash.isequal";
import { type ReactNode, useMemo } from "react";
import { useField } from "react-final-form";
import { FormattedMessage } from "react-intl";

import type {
    GQLMetadataSettingsFormFragment,
    GQLUpdateMetadataSettingsMutation,
    GQLUpdateMetadataSettingsMutationVariables,
} from "./MetadataSettingsForm.generated";
import { SAVED_SECRET, SecretField } from "./SecretField";

const TMDB_API_SETTINGS_URL = "https://www.themoviedb.org/settings/api";

export const metadataSettingsFragment = gql`
    fragment MetadataSettingsForm on MetadataSettings {
        hasTmdbAccessToken
        storeImages
        isAnimeListUsed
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
    isAnimeListUsed: boolean;
}

function getFormValues({ hasTmdbAccessToken, ...values }: GQLMetadataSettingsFormFragment): FormValues {
    return { ...values, ...(hasTmdbAccessToken ? { tmdbAccessToken: SAVED_SECRET } : {}) };
}

interface MetadataSettingsFormProps {
    settings: GQLMetadataSettingsFormFragment;
}

/** The mutation loads the query of `SettingsPage` again. */
export function MetadataSettingsForm({ settings }: MetadataSettingsFormProps) {
    const client = useApolloClient();
    const formApiRef = useFormApiRef<FormValues>();
    const [updateSettings] = useMutation<GQLUpdateMetadataSettingsMutation, GQLUpdateMetadataSettingsMutationVariables>(
        updateMetadataSettingsMutation,
        { refetchQueries: ["SettingsPage"], awaitRefetchQueries: true },
    );

    const initialValues = useMemo<FormValues>(() => getFormValues(settings), [settings]);

    const handleSubmit = async ({ tmdbAccessToken, storeImages, isAnimeListUsed }: FormValues, form: FormApi<FormValues>) => {
        const { data } = await updateSettings({
            variables: {
                input: { storeImages, isAnimeListUsed, ...(tmdbAccessToken === SAVED_SECRET ? {} : { tmdbAccessToken: tmdbAccessToken ?? null }) },
            },
        });
        client.cache.evict({ id: "ROOT_QUERY", fieldName: "isMetadataSourceConfigured" });
        const errors = data?.updateMetadataSettings.errors ?? [];
        if (errors.length > 0) {
            return Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]]));
        }
        // Hides the new token. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues({ hasTmdbAccessToken: Boolean(tmdbAccessToken), storeImages, isAnimeListUsed })));
    };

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
                                    defaultMessage="Names, descriptions and images of titles come from TMDB. Without an access token, only the names from the file paths are shown. A new token starts a scan of all libraries."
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
                                defaultMessage="“API Read Access Token” from the <link>TMDB account</link>"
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
                    <StoreImagesField />
                    <CheckboxField
                        name="isAnimeListUsed"
                        variant="horizontal"
                        fullWidth
                        fieldLabel={<FormattedMessage id="settings.metadata.recognition" defaultMessage="Recognition" />}
                        label={<FormattedMessage id="settings.metadata.isAnimeListUsed" defaultMessage="Recognize anime with AniDB" />}
                        helperText={
                            <FormattedMessage
                                id="settings.metadata.isAnimeListUsed.helperText"
                                defaultMessage="Scans also find anime by their names in other languages."
                            />
                        }
                    />
                </FieldSet>
            )}
        </FinalForm>
    );
}

function StoreImagesField() {
    const { input } = useField<boolean>("storeImages", { subscription: { value: true } });

    return (
        <CheckboxField
            name="storeImages"
            variant="horizontal"
            fullWidth
            fieldLabel={<FormattedMessage id="settings.metadata.images" defaultMessage="Images" />}
            label={<FormattedMessage id="settings.metadata.storeImages" defaultMessage="Store images in Kodiac" />}
            helperText={
                input.value ? (
                    <FormattedMessage
                        id="settings.metadata.storeImages.on"
                        defaultMessage="Images load faster and stay available when TMDB cannot be reached."
                    />
                ) : (
                    <FormattedMessage
                        id="settings.metadata.storeImages.off"
                        defaultMessage="The task “Delete unused images” deletes all stored images except uploaded ones."
                    />
                )
            }
        />
    );
}
