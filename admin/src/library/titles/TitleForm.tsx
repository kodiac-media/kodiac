import { gql, useApolloClient, useQuery } from "@apollo/client";
import { AutocompleteField, FieldSet, FinalForm, Loading, LocalErrorScopeApolloContext, TextField, useFormApiRef } from "@dextinity/admin";
import { queryUpdatedAt, resolveHasSaveConflict, useFormSaveConflict } from "@dextinity/cms-admin";
import { Stack } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { CenteredContent } from "@src/common/CenteredContent";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { QueryError } from "@src/common/QueryError";
import type { GQLGenre, GQLTitleField } from "@src/graphql.generated";
import type { FormApi } from "final-form";
import isEqual from "lodash.isequal";
import { useMemo } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { genreMessageDescriptorMap } from "../enums/Genre";
import { ChangedManually } from "./ChangedManually";
import { getTextsFormValues, getTranslationsInput, TextsFieldSet, type TextsFormValues } from "./TextsFieldSet";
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

type FormValues = TextsFormValues & {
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

function getFormValues(title: GQLTitleMetadataFragment | undefined): FormValues {
    return {
        ...getTextsFormValues(title?.translations ?? []),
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
                    translations: getTranslationsInput(values),
                    genres: values.genres.map(({ value }) => value),
                    year: values.year ? Number(values.year) : null,
                    sortName: values.sortName ?? null,
                },
            },
        });
        // The API restores the original text of cleared fields. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getFormValues(data?.updateTitle)));
    };

    const getFieldHint = (field: GQLTitleField) => title?.lockedFields.includes(field) && <ChangedManually />;
    const getGenreName = ({ value }: GenreOption) => intl.formatMessage(genreMessageDescriptorMap[value]);
    const sortedGenres = genreOptions.toSorted((a, b) => getGenreName(a).localeCompare(getGenreName(b), intl.locale));

    if (error) {
        return (
            <CenteredContent>
                <QueryError error={error} onRetry={() => refetch()} />
            </CenteredContent>
        );
    }
    if (loading && !title) {
        return (
            <CenteredContent>
                <Loading />
            </CenteredContent>
        );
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
                    <TextsFieldSet translations={title?.translations ?? []} />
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
                            label={<FormattedMessage id="library.titleForm.sortName" defaultMessage="Sort as" />}
                            helperText={
                                <FormattedMessage
                                    id="library.titleForm.sortName.help"
                                    defaultMessage="Name used for sorting. “Batman 2” places “The Dark Knight” next to the other Batman movies."
                                />
                            }
                        />
                    </FieldSet>
                </Stack>
            )}
        </FinalForm>
    );
}
