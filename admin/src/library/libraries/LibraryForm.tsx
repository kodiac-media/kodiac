import { gql, useApolloClient, useQuery } from "@apollo/client";
import { FieldSet, filterByFragment, FinalForm, Loading, SelectField, TextField, useFormApiRef } from "@dextinity/admin";
import { queryUpdatedAt, resolveHasSaveConflict, useFormSaveConflict } from "@dextinity/cms-admin";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import type { GQLLibraryMutationErrorCode } from "@src/graphql.generated";
import { FORM_ERROR } from "final-form";
import isEqual from "lodash.isequal";
import { type ReactNode, useMemo } from "react";
import { FormattedMessage } from "react-intl";

import { libraryTypeOptions } from "../enums/LibraryType";
import { FolderField } from "./FolderField";
import type {
    GQLCreateLibraryMutation,
    GQLCreateLibraryMutationVariables,
    GQLLibraryFormDetailsFragment,
    GQLLibraryQuery,
    GQLLibraryQueryVariables,
    GQLUpdateLibraryMutation,
    GQLUpdateLibraryMutationVariables,
} from "./LibraryForm.generated";

const libraryFormFragment = gql`
    fragment LibraryFormDetails on Library {
        name
        type
        folder
    }
`;

const libraryQuery = gql`
    query Library($id: ID!) {
        library(id: $id) {
            id
            updatedAt
            ...LibraryFormDetails
        }
    }
    ${libraryFormFragment}
`;

const createLibraryMutation = gql`
    mutation CreateLibrary($input: LibraryInput!) {
        createLibrary(input: $input) {
            library {
                id
                updatedAt
                ...LibraryFormDetails
            }
            errors {
                code
                field
            }
        }
    }
    ${libraryFormFragment}
`;

const updateLibraryMutation = gql`
    mutation UpdateLibrary($id: ID!, $input: LibraryUpdateInput!) {
        updateLibrary(id: $id, input: $input) {
            library {
                id
                updatedAt
                ...LibraryFormDetails
            }
            errors {
                code
                field
            }
        }
    }
    ${libraryFormFragment}
`;

type FormValues = GQLLibraryFormDetailsFragment;

const submissionErrorMessages: Record<GQLLibraryMutationErrorCode, ReactNode> = {
    folderInUse: (
        <FormattedMessage
            id="library.libraryForm.error.folderInUse"
            defaultMessage="Another library already uses this folder or a folder above or below."
        />
    ),
    folderNotFound: <FormattedMessage id="library.libraryForm.error.folderNotFound" defaultMessage="This folder does not exist on the server." />,
    mediaServiceUnavailable: (
        <FormattedMessage id="library.libraryForm.error.mediaServiceUnavailable" defaultMessage="The media service cannot be reached." />
    ),
};

function getSubmissionErrors(errors: { code: GQLLibraryMutationErrorCode; field: string | null }[] = []) {
    return errors.length > 0 ? Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]])) : undefined;
}

export function LibraryForm({ id }: { id?: string }) {
    const client = useApolloClient();
    const mode = id ? "edit" : "add";
    const formApiRef = useFormApiRef<FormValues>();
    const { showSuccess } = useFeedbackSnackbar();

    const { data, error, loading, refetch } = useQuery<GQLLibraryQuery, GQLLibraryQueryVariables>(
        libraryQuery,
        id ? { variables: { id } } : { skip: true },
    );

    const initialValues = useMemo<Partial<FormValues>>(
        () => (data ? filterByFragment<GQLLibraryFormDetailsFragment>(libraryFormFragment, data.library) : {}),
        [data],
    );

    const saveConflict = useFormSaveConflict({
        checkConflict: async () => {
            const updatedAt = await queryUpdatedAt(client, "library", id);
            return resolveHasSaveConflict(data?.library.updatedAt, updatedAt);
        },
        formApiRef,
        loadLatestVersion: async () => {
            await refetch();
        },
    });

    const handleSubmit = async ({ type, ...input }: FormValues) => {
        if (await saveConflict.checkForConflicts()) {
            throw new Error("Conflicts detected");
        }

        if (id) {
            const { data } = await client.mutate<GQLUpdateLibraryMutation, GQLUpdateLibraryMutationVariables>({
                mutation: updateLibraryMutation,
                variables: { id, input },
            });
            return getSubmissionErrors(data?.updateLibrary.errors);
        }

        const { data } = await client.mutate<GQLCreateLibraryMutation, GQLCreateLibraryMutationVariables>({
            mutation: createLibraryMutation,
            variables: { input: { ...input, type } },
            refetchQueries: ["LibrariesOverview"],
        });
        if (data?.createLibrary.library) {
            showSuccess(<FormattedMessage id="library.added" defaultMessage="Library “{name}” added" values={{ name: input.name }} />);
        }
        return getSubmissionErrors(data?.createLibrary.errors);
    };

    if (error) {
        throw error;
    }
    if (loading) {
        return <Loading behavior="fillPageHeight" />;
    }

    const fields = (
        <>
            <TextField required fullWidth variant="horizontal" name="name" label={<FormattedMessage id="library.name" defaultMessage="Name" />} />
            <SelectField
                required
                fullWidth
                variant="horizontal"
                name="type"
                label={<FormattedMessage id="library.type" defaultMessage="Type" />}
                options={libraryTypeOptions}
                disabled={mode === "edit"}
                helperText={
                    <FormattedMessage id="library.type.helperText" defaultMessage="Cannot be changed later. Anime can contain series and movies." />
                }
            />
            <FolderField />
        </>
    );

    return (
        <FinalForm<FormValues>
            apiRef={formApiRef}
            onSubmit={handleSubmit}
            mode={mode}
            initialValues={initialValues}
            initialValuesEqual={isEqual}
            subscription={{}}
        >
            {() => (
                <>
                    {saveConflict.dialogs}
                    {mode === "add" ? (
                        fields
                    ) : (
                        <FieldSet collapsible title={<FormattedMessage id="library.libraryForm.general" defaultMessage="General" />}>
                            {fields}
                        </FieldSet>
                    )}
                </>
            )}
        </FinalForm>
    );
}
