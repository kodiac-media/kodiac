import { gql, useApolloClient, useQuery } from "@apollo/client";
import {
    AutocompleteField,
    FieldSet,
    FinalForm,
    Loading,
    LocalErrorScopeApolloContext,
    TextAreaField,
    TextField,
    useFormApiRef,
} from "@dextinity/admin";
import { queryUpdatedAt, resolveHasSaveConflict, useFormSaveConflict } from "@dextinity/cms-admin";
import { Stack, Tab, Tabs } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { QueryError } from "@src/common/QueryError";
import type { GQLGenre, GQLLanguage, GQLTitleField, GQLTranslatedField } from "@src/graphql.generated";
import type { FormApi } from "final-form";
import isEqual from "lodash.isequal";
import { Fragment, useMemo, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { genreMessageDescriptorMap } from "../enums/Genre";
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

// `AutocompleteField` only supports objects
interface GenreOption {
    value: GQLGenre;
}

type FormValues = Record<GQLLanguage, { name?: string; overview?: string }> & {
    genres: GenreOption[];
    year?: string;
    sortName?: string;
};

const genreOptions = (Object.keys(genreMessageDescriptorMap) as GQLGenre[]).map((value) => ({ value }));
// Same limits as in the API
const MIN_YEAR = 1800;
const MAX_YEAR = 2200;

function validateYear(value: string | undefined) {
    if (value && (Number(value) < MIN_YEAR || Number(value) > MAX_YEAR)) {
        return (
            <FormattedMessage
                id="library.titleForm.invalidYear"
                defaultMessage="The year must be between {min} and {max}"
                values={{ min: String(MIN_YEAR), max: String(MAX_YEAR) }}
            />
        );
    }
}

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
    return {
        de: getValues("de"),
        en: getValues("en"),
        genres: title?.genres.map((value) => ({ value })) ?? [],
        year: title?.year?.toString(),
        sortName: title?.sortName ?? undefined,
    };
}

export function TitleForm({ id }: { id: string }) {
    const intl = useIntl();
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
                    genres: values.genres.map(({ value }) => value),
                    year: values.year ? Number(values.year) : null,
                    sortName: values.sortName ?? null,
                },
            },
        });
        // The API restores the original text of cleared fields. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues(data?.updateTitle)));
    };

    const changedManually = <FormattedMessage id="library.titleForm.changedManually" defaultMessage="Changed manually" />;
    const getTextHint = (field: GQLTranslatedField) => getTranslation(title, language)?.lockedFields.includes(field) && changedManually;
    const getFieldHint = (field: GQLTitleField) => title?.lockedFields.includes(field) && changedManually;
    const getGenreName = ({ value }: GenreOption) => intl.formatMessage(genreMessageDescriptorMap[value]);
    const sortedGenres = genreOptions.toSorted((a, b) => getGenreName(a).localeCompare(getGenreName(b), intl.locale));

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
                <Stack spacing={4}>
                    {saveConflict.dialogs}
                    <FieldSet
                        title={
                            <>
                                <FormattedMessage id="library.titleForm.texts" defaultMessage="Texts" />
                                <InfoTooltip>
                                    <FormattedMessage
                                        id="library.titleForm.texts.info"
                                        defaultMessage="Title and description come from TMDB. Changed texts are kept when the metadata is reloaded. After saving, a cleared field gets the text from TMDB again."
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
                                helperText={getTextHint("name")}
                            />
                            <TextAreaField
                                fullWidth
                                variant="horizontal"
                                name={`${language}.overview`}
                                // Grows with the text
                                rows={undefined}
                                minRows={5}
                                label={<FormattedMessage id="library.title.overview" defaultMessage="Description" />}
                                helperText={getTextHint("overview")}
                            />
                        </Fragment>
                    </FieldSet>
                    <FieldSet
                        title={
                            <>
                                <FormattedMessage id="library.titleForm.classification" defaultMessage="Classification" />
                                <InfoTooltip>
                                    <FormattedMessage
                                        id="library.titleForm.classification.info"
                                        defaultMessage="Genres and year come from TMDB. Changed values are kept when the metadata is reloaded. After saving, a cleared field gets the value from TMDB again."
                                    />
                                </InfoTooltip>
                            </>
                        }
                        initiallyExpanded
                    >
                        <AutocompleteField
                            fullWidth
                            multiple
                            variant="horizontal"
                            name="genres"
                            label={<FormattedMessage id="library.title.genres" defaultMessage="Genres" />}
                            options={sortedGenres}
                            getOptionLabel={getGenreName}
                            isOptionEqualToValue={(option, { value }) => option.value === value}
                            helperText={getFieldHint("genres")}
                        />
                        <TextField
                            fullWidth
                            variant="horizontal"
                            name="year"
                            label={<FormattedMessage id="library.title.year" defaultMessage="Year" />}
                            // `NumberField` adds a thousands separator
                            parse={(value: string) => value.replace(/\D/g, "").slice(0, 4)}
                            inputProps={{ inputMode: "numeric" }}
                            validate={validateYear}
                            helperText={getFieldHint("year")}
                        />
                        <TextField
                            fullWidth
                            variant="horizontal"
                            name="sortName"
                            label={<FormattedMessage id="library.titleForm.sortName" defaultMessage="Sort title" />}
                            helperText={
                                <FormattedMessage
                                    id="library.titleForm.sortName.help"
                                    defaultMessage="Only for the order in lists, for example “Matrix 1”"
                                />
                            }
                        />
                    </FieldSet>
                </Stack>
            )}
        </FinalForm>
    );
}

const LanguageTabs = styled(Tabs)(({ theme }) => ({
    marginBottom: theme.spacing(5),
})) as typeof Tabs;
