import { gql, useMutation } from "@apollo/client";
import { Alert, Button, Dialog, LocalErrorScopeApolloContext, messages } from "@dextinity/admin";
import { Search } from "@dextinity/admin-icons";
import { DialogActions, DialogContent, Stack, Typography } from "@mui/material";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import type { GQLLibraryType } from "@src/graphql.generated";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { libraryScanStateFragment } from "../enums/LibraryScanProgress";
import type { GQLRecognizeLibraryAgainMutation, GQLRecognizeLibraryAgainMutationVariables } from "./useRecognizeAgain.generated";

const recognizeLibraryAgainMutation = gql`
    mutation RecognizeLibraryAgain($id: ID!) {
        recognizeLibraryAgain(id: $id) {
            id
            ...LibraryScanState
        }
    }
    ${libraryScanStateFragment}
`;

interface RecognizeAgainOptions {
    id: string;
    name: string;
    type: GQLLibraryType;
    isScanning: boolean;
}

/** Action for `ActionsMenu` with its dialog. Empty if the library does not contain anime. */
export function useRecognizeAgain({ id, name, type, isScanning }: RecognizeAgainOptions) {
    const [open, setOpen] = useState(false);
    const [recognize, { loading, error, reset }] = useMutation<GQLRecognizeLibraryAgainMutation, GQLRecognizeLibraryAgainMutationVariables>(
        recognizeLibraryAgainMutation,
        {
            variables: { id },
            context: LocalErrorScopeApolloContext,
            onCompleted: () => setOpen(false),
            // The dialog shows the error
            onError: () => undefined,
        },
    );

    const close = () => {
        if (!loading) {
            setOpen(false);
        }
    };

    return {
        recognizeAgainAction:
            type === "anime"
                ? [
                      {
                          label: <FormattedMessage id="library.recognizeAgain" defaultMessage="Recognize again" />,
                          icon: <Search />,
                          disabled: isScanning,
                          onClick: () => {
                              reset();
                              setOpen(true);
                          },
                      },
                  ]
                : [],
        recognizeAgainDialog: (
            <Dialog
                open={open}
                onClose={close}
                title={
                    <FormattedMessage id="library.recognizeAgainDialog.title" defaultMessage="Recognize library “{name}” again?" values={{ name }} />
                }
            >
                <DialogContent>
                    <Stack spacing={4}>
                        {error && (
                            <Alert severity="error">
                                <ApiErrorReason error={error} />
                            </Alert>
                        )}
                        <Typography>
                            <FormattedMessage
                                id="library.recognizeAgainDialog.description"
                                defaultMessage="Kodiac searches for all anime again by the names of their folders and files. Titles that were assigned by hand keep their entry, changed texts stay. The files on the disk are not changed."
                            />
                        </Typography>
                        <Alert severity="warning">
                            <FormattedMessage
                                id="library.recognizeAgainDialog.warning"
                                defaultMessage="Assignments from before the support of AniDB are not marked as made by hand, so they can change. If a title gets another entry, its chosen images are lost. If its files move to another title, so are its playback states."
                            />
                        </Alert>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button variant="textDark" onClick={close} disabled={loading}>
                        <FormattedMessage {...messages.cancel} />
                    </Button>
                    <Button loading={loading} onClick={() => recognize()}>
                        <FormattedMessage id="library.recognizeAgain" defaultMessage="Recognize again" />
                    </Button>
                </DialogActions>
            </Dialog>
        ),
    };
}
