import { gql, useApolloClient, useQuery } from "@apollo/client";
import { FieldSet, FinalForm, Loading, TextAreaField, TextField, useFormApiRef } from "@dextinity/admin";
import { queryUpdatedAt, resolveHasSaveConflict, useFormSaveConflict } from "@dextinity/cms-admin";
import { Box, Paper, Typography } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import type { GQLLanguage, GQLTranslatedField } from "@src/graphql.generated";
import type { FormApi } from "final-form";
import isEqual from "lodash.isequal";
import { useMemo } from "react";
import { FormattedMessage } from "react-intl";

import type { GQLTitleQuery, GQLTitleQueryVariables, GQLUpdateTitleMutation, GQLUpdateTitleMutationVariables } from "./TitleForm.generated";
import { titleMetadataFragment } from "./titleMetadata";
import type { GQLTitleMetadataFragment } from "./titleMetadata.generated";
import { TitlePoster } from "./TitlePoster";

const POSTER_WIDTH = 200;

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
    });
    const title = data?.title;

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

    const getHelperText = (language: GQLLanguage, field: GQLTranslatedField) =>
        getTranslation(title, language)?.lockedFields.includes(field) && (
            <FormattedMessage
                id="library.titleForm.locked"
                defaultMessage="Changed manually and kept by scans. Clear the field to load the original text again."
            />
        );

    if (error) {
        throw error;
    }
    if (loading && !title) {
        return <Loading behavior="fillPageHeight" />;
    }

    return (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "flex-start" }}>
            <Paper sx={{ boxSizing: "content-box", width: POSTER_WIDTH, padding: 4 }}>
                <TitlePoster url={title?.posterUrl ?? null} width={POSTER_WIDTH} />
                {title?.originalName && (
                    <Typography variant="body2" sx={{ marginTop: 2 }}>
                        <FormattedMessage
                            id="library.titleForm.originalName"
                            defaultMessage="Original: {name}"
                            values={{ name: title.originalName }}
                        />
                    </Typography>
                )}
                <Typography variant="body2">{getTranslation(title, adminLanguage)?.genres.join(", ")}</Typography>
            </Paper>
            <Box sx={{ flex: 1, minWidth: 300 }}>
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
                            {languages.map((language) => (
                                <FieldSet key={language} initiallyExpanded title={languageLabels[language]}>
                                    <TextField
                                        fullWidth
                                        variant="horizontal"
                                        name={`${language}.name`}
                                        label={<FormattedMessage id="library.title.name" defaultMessage="Title" />}
                                        helperText={getHelperText(language, "name")}
                                    />
                                    <TextAreaField
                                        fullWidth
                                        variant="horizontal"
                                        name={`${language}.overview`}
                                        label={<FormattedMessage id="library.title.overview" defaultMessage="Description" />}
                                        helperText={getHelperText(language, "overview")}
                                    />
                                </FieldSet>
                            ))}
                        </>
                    )}
                </FinalForm>
            </Box>
        </Box>
    );
}
