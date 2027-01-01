import { gql, useMutation } from "@apollo/client";
import { Alert, Button, Dialog, LocalErrorScopeApolloContext, messages, TextField } from "@dextinity/admin";
import { DialogActions, DialogContent, Stack } from "@mui/material";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { MonospaceText } from "@src/common/MonospaceText";
import { Form } from "react-final-form";
import { FormattedMessage } from "react-intl";

import type {
    GQLResetMediaFileEditionMutation,
    GQLResetMediaFileEditionMutationVariables,
    GQLUpdateMediaFileEditionMutation,
    GQLUpdateMediaFileEditionMutationVariables,
} from "./EditionDialog.generated";
import type { GQLMediaFileDetailsFragment } from "./MediaFiles.generated";

const updateMediaFileEditionMutation = gql`
    mutation UpdateMediaFileEdition($id: ID!, $input: MediaFileEditionInput!) {
        updateMediaFileEdition(id: $id, input: $input) {
            id
            edition
            isEditionChangedManually
        }
    }
`;

const resetMediaFileEditionMutation = gql`
    mutation ResetMediaFileEdition($id: ID!) {
        resetMediaFileEdition(id: $id) {
            id
            edition
            isEditionChangedManually
        }
    }
`;

interface EditionDialogProps {
    file: Pick<GQLMediaFileDetailsFragment, "id" | "path" | "edition" | "isEditionChangedManually">;
    onClose: () => void;
}

export function EditionDialog({ file: { id, path, edition, isEditionChangedManually }, onClose }: EditionDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();
    const fileName = path.slice(path.lastIndexOf("/") + 1);
    const options = {
        context: LocalErrorScopeApolloContext,
        onError: () => {},
        onCompleted: () => {
            onClose();
            showSuccess(
                <FormattedMessage id="library.editionDialog.saved" defaultMessage="Edition of “{name}” changed" values={{ name: fileName }} />,
            );
        },
    };
    const [update, { loading: isUpdating, error: updateError }] = useMutation<
        GQLUpdateMediaFileEditionMutation,
        GQLUpdateMediaFileEditionMutationVariables
    >(updateMediaFileEditionMutation, options);
    const [reset, { loading: isResetting, error: resetError }] = useMutation<
        GQLResetMediaFileEditionMutation,
        GQLResetMediaFileEditionMutationVariables
    >(resetMediaFileEditionMutation, options);
    const error = updateError ?? resetError;
    const isSaving = isUpdating || isResetting;

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.editionDialog.title" defaultMessage="Change edition" />}
        >
            <Form<{ edition?: string }>
                initialValues={{ edition: edition ?? "" }}
                onSubmit={async (values) => {
                    await update({ variables: { id, input: { edition: values.edition ?? "" } } });
                }}
            >
                {({ handleSubmit, pristine }) => (
                    <form onSubmit={handleSubmit}>
                        <DialogContent>
                            <Stack spacing={4}>
                                {error && (
                                    <Alert severity="error">
                                        <ApiErrorReason error={error} />
                                    </Alert>
                                )}
                                {isEditionChangedManually && (
                                    <Alert
                                        severity="info"
                                        action={
                                            <Button variant="textDark" disabled={isSaving} onClick={() => reset({ variables: { id } })}>
                                                <FormattedMessage id="library.editionDialog.automatic" defaultMessage="Use file name" />
                                            </Button>
                                        }
                                    >
                                        <FormattedMessage
                                            id="library.editionDialog.manual"
                                            defaultMessage="Changed manually. Scans don't change this."
                                        />
                                    </Alert>
                                )}
                                <MonospaceText sx={{ overflowWrap: "anywhere" }}>{path}</MonospaceText>
                                <TextField
                                    name="edition"
                                    variant="horizontal"
                                    fullWidth
                                    autoFocus
                                    inputProps={{ maxLength: 100 }}
                                    placeholder="Extended Edition"
                                    label={<FormattedMessage id="library.editionDialog.edition" defaultMessage="Edition" />}
                                    helperText={
                                        <FormattedMessage
                                            id="library.editionDialog.helperText"
                                            defaultMessage="Files with the same name belong to one edition. Empty for the standard version."
                                        />
                                    }
                                />
                            </Stack>
                        </DialogContent>
                        <DialogActions>
                            <Button variant="textDark" onClick={onClose}>
                                <FormattedMessage {...messages.cancel} />
                            </Button>
                            <Button type="submit" disabled={pristine || isSaving}>
                                <FormattedMessage {...messages.save} />
                            </Button>
                        </DialogActions>
                    </form>
                )}
            </Form>
        </Dialog>
    );
}
