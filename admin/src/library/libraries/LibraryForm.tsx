import { gql, useApolloClient, useQuery } from "@apollo/client";
import { FieldSet, filterByFragment, FinalForm, Loading, LocalErrorScopeApolloContext, TextField, useFormApiRef } from "@dextinity/admin";
import { queryUpdatedAt, resolveHasSaveConflict, useFormSaveConflict } from "@dextinity/cms-admin";
import { CenteredContent } from "@src/common/CenteredContent";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { QueryError } from "@src/common/QueryError";
import type { GQLLibraryMutationErrorCode } from "@src/graphql.generated";
import { FORM_ERROR } from "final-form";
import isEqual from "lodash.isequal";
import { type ReactNode, useMemo } from "react";
import { FormattedMessage } from "react-intl";

import { FoldersField } from "./FoldersField";
import type {
    GQLCreateLibraryMutation,
    GQLCreateLibraryMutationVariables,
    GQLLibraryFormDetailsFragment,
    GQLLibraryQuery,
    GQLLibraryQueryVariables,
    GQLUpdateLibraryMutation,
    GQLUpdateLibraryMutationVariables,
} from "./LibraryForm.generated";
import { LibraryTypeField } from "./LibraryTypeField";
import { ChangesCanceledError, useConfirmChangesDialog } from "./useConfirmChangesDialog";

const libraryFormFragment = gql`
    fragment LibraryFormDetails on Library {
        name
        type
        folders
    }
`;

const libraryQuery = gql`
    query Library($id: ID!) {
        library(id: $id) {
            id
            updatedAt
            titleCount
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
    mutation UpdateLibrary($id: ID!, $input: LibraryInput!) {
        updateLibrary(id: $id, input: $input) {
            library {
                id
                updatedAt
                scanStatus
                scanError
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
    folderNotFound: <FormattedMessage id="library.libraryForm.error.folderNotFound" defaultMessage="A folder does not exist on the server." />,
    foldersOverlap: (
        <FormattedMessage
            id="library.libraryForm.error.foldersOverlap"
            defaultMessage="One folder contains another one. The upper folder is enough."
        />
    ),
    mediaServiceUnavailable: (
        <FormattedMessage id="library.libraryForm.error.mediaServiceUnavailable" defaultMessage="The media service cannot be reached." />
    ),
};

function getSubmissionErrors(errors: { code: GQLLibraryMutationErrorCode; field: string | null }[] = []) {
    return errors.length > 0 ? Object.fromEntries(errors.map(({ code, field }) => [field ?? FORM_ERROR, submissionErrorMessages[code]])) : undefined;
}

interface LibraryFormProps {
    id?: string;
    onSaveCanceled?: () => void;
}

export function LibraryForm({ id, onSaveCanceled }: LibraryFormProps) {
    const client = useApolloClient();
    const mode = id ? "edit" : "add";
    const formApiRef = useFormApiRef<FormValues>();
    const { showSuccess } = useFeedbackSnackbar();
    const { confirmChanges, confirmChangesDialog } = useConfirmChangesDialog();

    const { data, error, loading, refetch } = useQuery<GQLLibraryQuery, GQLLibraryQueryVariables>(
        libraryQuery,
        id ? { variables: { id }, context: LocalErrorScopeApolloContext } : { skip: true },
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

    const handleSubmit = async (input: FormValues) => {
        if (await saveConflict.checkForConflicts()) {
            throw new Error("Conflicts detected");
        }

        if (id) {
            const library = data?.library;
            if (library?.titleCount && !(await confirmChanges(library, input))) {
                // After the save boundary has finished saving
                setTimeout(() => onSaveCanceled?.());
                throw new ChangesCanceledError();
            }
            const { data: updateData } = await client.mutate<GQLUpdateLibraryMutation, GQLUpdateLibraryMutationVariables>({
                mutation: updateLibraryMutation,
                variables: { id, input },
            });
            return getSubmissionErrors(updateData?.updateLibrary.errors);
        }

        const { data: createData } = await client.mutate<GQLCreateLibraryMutation, GQLCreateLibraryMutationVariables>({
            mutation: createLibraryMutation,
            variables: { input },
            refetchQueries: ["LibrariesOverview"],
        });
        if (createData?.createLibrary.library) {
            showSuccess(<FormattedMessage id="library.added" defaultMessage="Library “{name}” added" values={{ name: input.name }} />);
        }
        return getSubmissionErrors(createData?.createLibrary.errors);
    };

    if (error) {
        return (
            <CenteredContent>
                <QueryError error={error} onRetry={() => refetch()} />
            </CenteredContent>
        );
    }
    if (loading) {
        return (
            <CenteredContent>
                <Loading />
            </CenteredContent>
        );
    }

    const fields = (
        <>
            <TextField required fullWidth variant="horizontal" name="name" label={<FormattedMessage id="library.name" defaultMessage="Name" />} />
            <LibraryTypeField />
            <FoldersField />
        </>
    );

    return (
        <FinalForm<FormValues>
            apiRef={formApiRef}
            onSubmit={handleSubmit}
            mode={mode}
            initialValues={initialValues}
            initialValuesEqual={isEqual}
            // An empty error keeps the changes in the form without a message
            resolveSubmitErrors={(error) => ({ [FORM_ERROR]: error instanceof ChangesCanceledError ? "" : String(error) })}
            subscription={{}}
        >
            {() => (
                <>
                    {saveConflict.dialogs}
                    {confirmChangesDialog}
                    {mode === "add" ? (
                        fields
                    ) : (
                        <FieldSet
                            collapsible
                            title={
                                <>
                                    <FormattedMessage id="library.libraryForm.general" defaultMessage="General" />
                                    <InfoTooltip>
                                        <FormattedMessage
                                            id="library.libraryForm.general.info"
                                            defaultMessage="A new type or other folders start a scan of the library. The files on the disk are never changed."
                                        />
                                    </InfoTooltip>
                                </>
                            }
                        >
                            {fields}
                        </FieldSet>
                    )}
                </>
            )}
        </FinalForm>
    );
}
