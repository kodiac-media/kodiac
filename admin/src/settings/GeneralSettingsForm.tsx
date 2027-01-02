import { gql, useMutation } from "@apollo/client";
import { AutocompleteField, FieldSet, FinalForm } from "@dextinity/admin";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { useMemo } from "react";
import { FormattedMessage } from "react-intl";

import type {
    GQLGeneralSettingsFormFragment,
    GQLUpdateGeneralSettingsMutation,
    GQLUpdateGeneralSettingsMutationVariables,
} from "./GeneralSettingsForm.generated";

export const generalSettingsFragment = gql`
    fragment GeneralSettingsForm on GeneralSettings {
        timeZone
    }
`;

const updateGeneralSettingsMutation = gql`
    mutation UpdateGeneralSettings($input: GeneralSettingsInput!) {
        updateGeneralSettings(input: $input) {
            timeZone
        }
    }
`;

// `AutocompleteField` only supports objects
interface TimeZone {
    name: string;
}

interface FormValues {
    timeZone: TimeZone;
}

// Browsers leave out UTC
const timeZones: TimeZone[] = [...new Set([...Intl.supportedValuesOf("timeZone"), "UTC"])].map((name) => ({ name }));

interface GeneralSettingsFormProps {
    settings: GQLGeneralSettingsFormFragment;
}

/** The mutation loads the query of `SettingsPage` again. */
export function GeneralSettingsForm({ settings: { timeZone } }: GeneralSettingsFormProps) {
    const [updateSettings] = useMutation<GQLUpdateGeneralSettingsMutation, GQLUpdateGeneralSettingsMutationVariables>(updateGeneralSettingsMutation, {
        refetchQueries: ["SettingsPage"],
        awaitRefetchQueries: true,
    });
    const initialValues = useMemo(() => ({ timeZone: { name: timeZone } }), [timeZone]);

    return (
        <FinalForm<FormValues>
            onSubmit={async ({ timeZone }) => {
                await updateSettings({ variables: { input: { timeZone: timeZone.name } } });
            }}
            mode="edit"
            initialValues={initialValues}
            subscription={{}}
        >
            {() => (
                <FieldSet
                    initiallyExpanded
                    title={
                        <>
                            <FormattedMessage id="settings.general.title" defaultMessage="Date and time" />
                            <InfoTooltip>
                                <FormattedMessage id="settings.general.info" defaultMessage="The time zone applies to the schedules of all tasks." />
                            </InfoTooltip>
                        </>
                    }
                >
                    <AutocompleteField
                        required
                        disableClearable
                        fullWidth
                        variant="horizontal"
                        name="timeZone"
                        label={<FormattedMessage id="settings.general.timeZone" defaultMessage="Time zone" />}
                        options={timeZones}
                        getOptionLabel={({ name }: TimeZone) => name}
                        isOptionEqualToValue={(option: TimeZone, value: TimeZone) => option.name === value.name}
                    />
                </FieldSet>
            )}
        </FinalForm>
    );
}
