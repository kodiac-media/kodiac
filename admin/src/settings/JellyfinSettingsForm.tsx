import { gql, useMutation } from "@apollo/client";
import { FieldSet, FinalForm, SwitchField, TextField } from "@dextinity/admin";
import { InfoTooltip } from "@src/common/InfoTooltip";
import type { GQLJellyfinSettingsMutationErrorCode } from "@src/graphql.generated";
import { FORM_ERROR, type FormApi, type SubmissionErrors } from "final-form";
import isEqual from "lodash.isequal";
import { type ReactNode, useMemo } from "react";
import { FormattedMessage } from "react-intl";

import type {
    GQLJellyfinSettingsFormFragment,
    GQLUpdateJellyfinSettingsMutation,
    GQLUpdateJellyfinSettingsMutationVariables,
} from "./JellyfinSettingsForm.generated";
import { SAVED_SECRET, SecretField } from "./SecretField";
import { SignOutDevicesButton } from "./SignOutDevicesButton";

const MIN_PASSWORD_LENGTH = 8;

export const jellyfinSettingsFragment = gql`
    fragment JellyfinSettingsForm on JellyfinSettings {
        isEnabled
        username
        hasPassword
        deviceCount
    }
`;

const updateJellyfinSettingsMutation = gql`
    mutation UpdateJellyfinSettings($input: JellyfinSettingsInput!) {
        updateJellyfinSettings(input: $input) {
            errors {
                code
                field
            }
        }
    }
`;

const submissionErrorMessages: Record<GQLJellyfinSettingsMutationErrorCode, ReactNode> = {
    usernameMissing: <FormattedMessage id="settings.jellyfin.error.usernameMissing" defaultMessage="Needed for the access of the apps" />,
    passwordMissing: <FormattedMessage id="settings.jellyfin.error.passwordMissing" defaultMessage="Needed for the access of the apps" />,
};

/** Thrown instead of returned, because `FinalForm` would treat the values as saved. */
class SubmissionError extends Error {
    constructor(readonly fields: SubmissionErrors) {
        super("The API did not accept the values");
    }
}

function resolveSubmitErrors(error: unknown): SubmissionErrors {
    return error instanceof SubmissionError ? error.fields : { [FORM_ERROR]: String(error) };
}

interface FormValues {
    isEnabled: boolean;
    username?: string;
    password?: string;
}

function getFormValues({ isEnabled, username, hasPassword }: Omit<GQLJellyfinSettingsFormFragment, "deviceCount">): FormValues {
    return { isEnabled, username: username ?? undefined, ...(hasPassword ? { password: SAVED_SECRET } : {}) };
}

function validatePassword(password: string | undefined): ReactNode {
    return password && password.length < MIN_PASSWORD_LENGTH ? (
        <FormattedMessage
            id="settings.jellyfin.error.passwordTooShort"
            defaultMessage="At least {count} characters"
            values={{ count: MIN_PASSWORD_LENGTH }}
        />
    ) : undefined;
}

interface JellyfinSettingsFormProps {
    settings: GQLJellyfinSettingsFormFragment;
}

/** The mutation loads the query of `SettingsPage` again. */
export function JellyfinSettingsForm({ settings }: JellyfinSettingsFormProps) {
    const [updateSettings] = useMutation<GQLUpdateJellyfinSettingsMutation, GQLUpdateJellyfinSettingsMutationVariables>(
        updateJellyfinSettingsMutation,
        { refetchQueries: ["SettingsPage"], awaitRefetchQueries: true },
    );
    const { isEnabled, username, hasPassword, deviceCount } = settings;
    const initialValues = useMemo(() => getFormValues({ isEnabled, username, hasPassword }), [isEnabled, username, hasPassword]);

    const handleSubmit = async ({ isEnabled, username, password }: FormValues, form: FormApi<FormValues>) => {
        const { data } = await updateSettings({
            variables: {
                input: { isEnabled, username: username ?? null, ...(password === SAVED_SECRET ? {} : { password: password ?? null }) },
            },
        });
        const errors = data?.updateJellyfinSettings.errors ?? [];
        if (errors.length > 0) {
            throw new SubmissionError(Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]])));
        }
        // Hides the new password. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues({ isEnabled, username: username ?? null, hasPassword: Boolean(password) })));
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
                            <FormattedMessage id="settings.jellyfin.title" defaultMessage="Jellyfin apps" />
                            <InfoTooltip>
                                <FormattedMessage
                                    id="settings.jellyfin.info"
                                    defaultMessage="Apps such as Swiftfin connect to the address of the site with “/jellyfin” at the end. A new username or password signs out all devices. They share the watch progress of the site."
                                />
                            </InfoTooltip>
                        </>
                    }
                    endAdornment={deviceCount > 0 && <SignOutDevicesButton deviceCount={deviceCount} />}
                >
                    <SwitchField
                        name="isEnabled"
                        variant="horizontal"
                        fullWidth
                        fieldLabel={<FormattedMessage id="settings.jellyfin.access" defaultMessage="Access" />}
                        label={<FormattedMessage id="settings.jellyfin.isEnabled" defaultMessage="Allow Jellyfin apps" />}
                    />
                    <TextField
                        name="username"
                        variant="horizontal"
                        fullWidth
                        autoComplete="off"
                        label={<FormattedMessage id="settings.jellyfin.username" defaultMessage="Username" />}
                    />
                    <SecretField
                        name="password"
                        label={<FormattedMessage id="settings.jellyfin.password" defaultMessage="Password" />}
                        validate={validatePassword}
                    />
                </FieldSet>
            )}
        </FinalForm>
    );
}
