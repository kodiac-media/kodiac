import { gql, useApolloClient } from "@apollo/client";
import { FinalForm, useFormApiRef } from "@dextinity/admin";
import { queryUpdatedAt, resolveHasSaveConflict, useFormSaveConflict } from "@dextinity/cms-admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import type { FormApi } from "final-form";
import isEqual from "lodash.isequal";
import { useMemo } from "react";

import type { GQLEpisodeFormFragment, GQLUpdateEpisodeMutation, GQLUpdateEpisodeMutationVariables } from "./EpisodeForm.generated";
import { getTextsFormValues, getTranslationsInput, TextsFieldSet, type TextsFormValues } from "./TextsFieldSet";

export const episodeFormFragment = gql`
    fragment EpisodeForm on Episode {
        id
        updatedAt
        name(language: $language)
        overview(language: $language)
        translations {
            id
            language
            name
            overview
            lockedFields
        }
    }
`;

const updateEpisodeMutation = gql`
    mutation UpdateEpisode($id: ID!, $input: EpisodeUpdateInput!, $language: Language!) {
        updateEpisode(id: $id, input: $input) {
            ...EpisodeForm
        }
    }
    ${episodeFormFragment}
`;

interface EpisodeFormProps {
    episode: GQLEpisodeFormFragment;
    onReload: () => Promise<unknown>;
}

export function EpisodeForm({ episode: { id, updatedAt, translations }, onReload }: EpisodeFormProps) {
    const client = useApolloClient();
    const { language } = useAdminLanguage();
    const formApiRef = useFormApiRef<TextsFormValues>();
    const initialValues = useMemo(() => getTextsFormValues(translations), [translations]);

    const saveConflict = useFormSaveConflict({
        checkConflict: async () => resolveHasSaveConflict(updatedAt, await queryUpdatedAt(client, "episode", id)),
        formApiRef,
        loadLatestVersion: async () => {
            await onReload();
        },
    });

    const handleSubmit = async (values: TextsFormValues, form: FormApi<TextsFormValues>) => {
        if (await saveConflict.checkForConflicts()) {
            throw new Error("Conflicts detected");
        }
        const { data } = await client.mutate<GQLUpdateEpisodeMutation, GQLUpdateEpisodeMutationVariables>({
            mutation: updateEpisodeMutation,
            variables: { id, language, input: { translations: getTranslationsInput(values) } },
        });
        // The API restores the original text of cleared fields. `FinalForm` resets to the submitted values first.
        setTimeout(() => form.initialize(getTextsFormValues(data?.updateEpisode.translations ?? [])));
    };

    return (
        <FinalForm<TextsFormValues>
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
                    <TextsFieldSet translations={translations} />
                </>
            )}
        </FinalForm>
    );
}
