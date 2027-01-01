import { gql, useMutation } from "@apollo/client";
import { FieldSet, FinalForm, SelectField } from "@dextinity/admin";
import { Link } from "@mui/material";
import { InfoTooltip } from "@src/common/InfoTooltip";
import type { GQLRatingSettingsMutationErrorCode, GQLRatingSource } from "@src/graphql.generated";
import { FORM_ERROR, type FormApi, type SubmissionErrors } from "final-form";
import isEqual from "lodash.isequal";
import { type ReactNode, useMemo } from "react";
import { FormattedMessage } from "react-intl";

import { ratingSourceOptions } from "./enums/RatingSource";
import type {
    GQLRatingSettingsFormFragment,
    GQLUpdateRatingSettingsMutation,
    GQLUpdateRatingSettingsMutationVariables,
} from "./RatingSettingsForm.generated";
import { SAVED_SECRET, SecretField } from "./SecretField";

const MDBLIST_API_SETTINGS_URL = "https://mdblist.com/preferences/#api";

export const ratingSettingsFragment = gql`
    fragment RatingSettingsForm on RatingSettings {
        hasMdblistApiKey
        mainRatingSource
    }
`;

const updateRatingSettingsMutation = gql`
    mutation UpdateRatingSettings($input: RatingSettingsInput!) {
        updateRatingSettings(input: $input) {
            errors {
                code
                field
            }
        }
    }
`;

const submissionErrorMessages: Record<GQLRatingSettingsMutationErrorCode, ReactNode> = {
    keyRejected: <FormattedMessage id="settings.ratings.error.keyRejected" defaultMessage="MDBList rejected this key." />,
    providerUnavailable: (
        <FormattedMessage
            id="settings.ratings.error.providerUnavailable"
            defaultMessage="The key was not saved, because the server cannot check it. MDBList cannot be reached or its limit is used up."
        />
    ),
};

/** Thrown instead of returned, because `FinalForm` would treat the values as saved. The same key could then not be saved again. */
class SubmissionError extends Error {
    constructor(readonly fields: SubmissionErrors) {
        super("The API did not accept the values");
    }
}

function resolveSubmitErrors(error: unknown): SubmissionErrors {
    return error instanceof SubmissionError ? error.fields : { [FORM_ERROR]: String(error) };
}

interface FormValues {
    mdblistApiKey?: string;
    mainRatingSource: GQLRatingSource;
}

function getFormValues({ hasMdblistApiKey, mainRatingSource }: GQLRatingSettingsFormFragment): FormValues {
    return { mainRatingSource, ...(hasMdblistApiKey ? { mdblistApiKey: SAVED_SECRET } : {}) };
}

interface RatingSettingsFormProps {
    settings: GQLRatingSettingsFormFragment;
}

/** The mutation loads the query of `SettingsPage` again. */
export function RatingSettingsForm({ settings }: RatingSettingsFormProps) {
    const [updateSettings] = useMutation<GQLUpdateRatingSettingsMutation, GQLUpdateRatingSettingsMutationVariables>(updateRatingSettingsMutation, {
        refetchQueries: ["SettingsPage"],
        awaitRefetchQueries: true,
    });

    const initialValues = useMemo<FormValues>(() => getFormValues(settings), [settings]);

    const handleSubmit = async ({ mdblistApiKey, mainRatingSource }: FormValues, form: FormApi<FormValues>) => {
        const { data } = await updateSettings({
            variables: {
                input: { mainRatingSource, ...(mdblistApiKey === SAVED_SECRET ? {} : { mdblistApiKey: mdblistApiKey ?? null }) },
            },
        });
        const errors = data?.updateRatingSettings.errors ?? [];
        if (errors.length > 0) {
            throw new SubmissionError(Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]])));
        }
        // Hides the new key. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues({ hasMdblistApiKey: Boolean(mdblistApiKey), mainRatingSource })));
    };

    return (
        <FinalForm<FormValues>
            onSubmit={handleSubmit}
            resolveSubmitErrors={resolveSubmitErrors}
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
                            <FormattedMessage id="settings.ratings.title" defaultMessage="Ratings" />
                            <InfoTooltip>
                                <FormattedMessage
                                    id="settings.ratings.info"
                                    defaultMessage="Ratings of other websites come from MDBList. Without a key, the site only shows the one of TMDB. A new key starts the task “Update ratings”."
                                />
                            </InfoTooltip>
                        </>
                    }
                >
                    <SecretField
                        name="mdblistApiKey"
                        label={<FormattedMessage id="settings.ratings.mdblistApiKey" defaultMessage="API key for MDBList" />}
                        helperText={
                            <FormattedMessage
                                id="settings.ratings.mdblistApiKey.helperText"
                                defaultMessage="Free “API Key” from the <link>MDBList account</link>"
                                values={{
                                    link: (chunks) => (
                                        <Link
                                            key="link"
                                            sx={{ fontSize: "inherit" }}
                                            href={MDBLIST_API_SETTINGS_URL}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            {chunks}
                                        </Link>
                                    ),
                                }}
                            />
                        }
                    />
                    <SelectField<GQLRatingSource>
                        required
                        fullWidth
                        variant="horizontal"
                        name="mainRatingSource"
                        label={<FormattedMessage id="settings.ratings.mainRatingSource" defaultMessage="Main rating" />}
                        helperText={
                            <FormattedMessage
                                id="settings.ratings.mainRatingSource.helperText"
                                defaultMessage="Shown first on the site. Titles without it use the one of TMDB."
                            />
                        }
                        options={ratingSourceOptions}
                    />
                </FieldSet>
            )}
        </FinalForm>
    );
}
