import { gql, useApolloClient, useQuery } from "@apollo/client";
import { FieldSet, FinalForm, Loading, LocalErrorScopeApolloContext, TextAreaField, TextField, useFormApiRef } from "@dextinity/admin";
import { queryUpdatedAt, resolveHasSaveConflict, useFormSaveConflict } from "@dextinity/cms-admin";
import { Tab, Tabs } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { QueryError } from "@src/common/QueryError";
import type { GQLLanguage, GQLTranslatedField } from "@src/graphql.generated";
import type { FormApi } from "final-form";
import isEqual from "lodash.isequal";
import { Fragment, useMemo, useState } from "react";
import { FormattedMessage } from "react-intl";

import type { GQLTitleQuery, GQLTitleQueryVariables, GQLUpdateTitleMutation, GQLUpdateTitleMutationVariables } from "./TitleForm.generated";
import { titleMetadataFragment } from "./titleMetadata";
import type { GQLTitleMetadataFragment } from "./titleMetadata.generated";

const titleQuery = gql`
    query Title($id: ID!, $language: Language!) {
        title(id: $id) {
            ...TitleMetadata
        }
    }
    ${titleMetadataFragment}
`;

const updateTitleMutation = gql`
    mutation UpdateTitle($id: ID!, $input: TitleUpdateInput!, $language: Language!) {
        updateTitle(id: $id, input: $input) {
            ...TitleMetadata
        }
    }
    ${titleMetadataFragment}
`;

type FormValues = Record<GQLLanguage, { name?: string; overview?: string }>;

const languages = ["de", "en"] as const satisfies GQLLanguage[];

const languageLabels = {
    de: <FormattedMessage id="library.language.de" defaultMessage="German" />,
    en: <FormattedMessage id="library.language.en" defaultMessage="English" />,
};

function getTranslation(title: GQLTitleMetadataFragment | undefined, language: GQLLanguage) {
    return title?.translations.find((translation) => translation.language === language);
}

function getFormValues(title: GQLTitleMetadataFragment | undefined): FormValues {
    const getValues = (language: GQLLanguage) => {
        const translation = getTranslation(title, language);
        return { name: translation?.name ?? undefined, overview: translation?.overview ?? undefined };
    };
    return { de: getValues("de"), en: getValues("en") };
}

export function TitleForm({ id }: { id: string }) {
    const client = useApolloClient();
    const { language: adminLanguage } = useAdminLanguage();
    const formApiRef = useFormApiRef<FormValues>();
    const { data, error, loading, refetch } = useQuery<GQLTitleQuery, GQLTitleQueryVariables>(titleQuery, {
        variables: { id, language: adminLanguage },
        context: LocalErrorScopeApolloContext,
    });
    const title = data?.title;
    const [language, setLanguage] = useState<GQLLanguage>(adminLanguage);

    const initialValues = useMemo(() => getFormValues(title), [title]);

    const saveConflict = useFormSaveConflict({
        checkConflict: async () => resolveHasSaveConflict(title?.updatedAt, await queryUpdatedAt(client, "title", id)),
        formApiRef,
        loadLatestVersion: async () => {
            await refetch();
        },
    });

    const handleSubmit = async (values: FormValues, form: FormApi<FormValues>) => {
        if (await saveConflict.checkForConflicts()) {
            throw new Error("Conflicts detected");
        }
        const { data } = await client.mutate<GQLUpdateTitleMutation, GQLUpdateTitleMutationVariables>({
            mutation: updateTitleMutation,
            variables: {
                id,
                language: adminLanguage,
                input: {
                    translations: languages.map((language) => ({
                        language,
                        name: values[language]?.name ?? null,
                        overview: values[language]?.overview ?? null,
                    })),
                },
            },
        });
        // The API restores the original text of cleared fields. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues(data?.updateTitle)));
    };

    const getHelperText = (field: GQLTranslatedField) =>
        getTranslation(title, language)?.lockedFields.includes(field) && (
            <FormattedMessage
                id="library.titleForm.locked"
                defaultMessage="Changed manually and kept by scans. Clearing the field loads the original text again."
            />
        );

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (loading && !title) {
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
                <>
                    {saveConflict.dialogs}
                    <FieldSet
                        title={
                            <>
                                <FormattedMessage id="library.titleForm.texts" defaultMessage="Texts" />
                                <InfoTooltip>
                                    <FormattedMessage
                                        id="library.titleForm.texts.info"
                                        defaultMessage="Title and description come from TMDB. Scans and “Reload metadata” only update texts that were not changed manually. A cleared field is loaded from TMDB again."
                                    />
                                </InfoTooltip>
                            </>
                        }
                        initiallyExpanded
                    >
                        <LanguageTabs value={language} onChange={(_, value) => setLanguage(value)}>
                            {languages.map((language) => (
                                <Tab key={language} value={language} label={languageLabels[language]} />
                            ))}
                        </LanguageTabs>
                        <Fragment key={language}>
                            <TextField
                                fullWidth
                                variant="horizontal"
                                name={`${language}.name`}
                                label={<FormattedMessage id="library.title.name" defaultMessage="Title" />}
                                helperText={getHelperText("name")}
                            />
                            <TextAreaField
                                fullWidth
                                variant="horizontal"
                                name={`${language}.overview`}
                                // Grows with the text
                                rows={undefined}
                                minRows={5}
                                label={<FormattedMessage id="library.title.overview" defaultMessage="Description" />}
                                helperText={getHelperText("overview")}
                            />
                        </Fragment>
                    </FieldSet>
                </>
            )}
        </FinalForm>
    );
}

const LanguageTabs = styled(Tabs)(({ theme }) => ({
    marginBottom: theme.spacing(5),
})) as typeof Tabs;
