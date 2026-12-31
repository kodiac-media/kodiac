import { gql, useMutation, useQuery } from "@apollo/client";
import { AutocompleteField, FieldSet, FinalForm, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { QueryError } from "@src/common/QueryError";
import { useMemo } from "react";
import { FormattedMessage } from "react-intl";

import type {
    GQLGeneralSettingsQuery,
    GQLGeneralSettingsQueryVariables,
    GQLUpdateGeneralSettingsMutation,
    GQLUpdateGeneralSettingsMutationVariables,
} from "./GeneralSettingsForm.generated";

const generalSettingsQuery = gql`
    query GeneralSettings {
        generalSettings {
            timeZone
        }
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

export function GeneralSettingsForm() {
    const { data, error, refetch } = useQuery<GQLGeneralSettingsQuery, GQLGeneralSettingsQueryVariables>(generalSettingsQuery, {
        context: LocalErrorScopeApolloContext,
    });
    const [updateSettings] = useMutation<GQLUpdateGeneralSettingsMutation, GQLUpdateGeneralSettingsMutationVariables>(updateGeneralSettingsMutation, {
        refetchQueries: [generalSettingsQuery],
        awaitRefetchQueries: true,
    });
    const timeZone = data?.generalSettings.timeZone;
    const initialValues = useMemo(() => (timeZone ? { timeZone: { name: timeZone } } : undefined), [timeZone]);

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!initialValues) {
        return <Loading />;
    }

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
                            <FormattedMessage id="settings.general.title" defaultMessage="General" />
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
