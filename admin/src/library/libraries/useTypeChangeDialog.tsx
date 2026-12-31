import { Alert, Button, Dialog, messages } from "@dextinity/admin";
import { DialogActions, DialogContent, Stack, Typography } from "@mui/material";
import { type ReactNode, useState } from "react";
import { FormattedMessage } from "react-intl";

export class TypeChangeCanceledError extends Error {}

interface Confirmation {
    libraryName: string;
    resolve: (isConfirmed: boolean) => void;
}

interface TypeChangeDialogApi {
    /** Opens the dialog and waits for the decision. */
    confirmTypeChange: (libraryName: string) => Promise<boolean>;
    typeChangeDialog: ReactNode;
}

export function useTypeChangeDialog(): TypeChangeDialogApi {
    const [open, setOpen] = useState(false);
    // Stays set while the dialog fades out
    const [confirmation, setConfirmation] = useState<Confirmation>();

    const close = (isConfirmed: boolean) => {
        setOpen(false);
        confirmation?.resolve(isConfirmed);
    };

    return {
        confirmTypeChange: (libraryName) =>
            new Promise((resolve) => {
                setConfirmation({ libraryName, resolve });
                setOpen(true);
            }),
        typeChangeDialog: (
            <Dialog
                open={open}
                onClose={() => close(false)}
                title={
                    <FormattedMessage
                        id="library.typeChangeDialog.title"
                        defaultMessage="Change type of “{name}”?"
                        values={{ name: confirmation?.libraryName }}
                    />
                }
            >
                <DialogContent>
                    <Stack spacing={4}>
                        <Typography>
                            <FormattedMessage
                                id="library.typeChangeDialog.description"
                                defaultMessage="Kodiac scans the library again and reads all file names with the new type. Titles that stay the same keep everything. The files on the disk are not changed."
                            />
                        </Typography>
                        <Alert severity="warning">
                            <FormattedMessage
                                id="library.typeChangeDialog.warning"
                                defaultMessage="If a movie becomes a series or the other way round, its manual changes, assignment and playback states are lost."
                            />
                        </Alert>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button variant="textDark" onClick={() => close(false)}>
                        <FormattedMessage {...messages.cancel} />
                    </Button>
                    <Button onClick={() => close(true)}>
                        <FormattedMessage id="library.typeChangeDialog.confirm" defaultMessage="Change type" />
                    </Button>
                </DialogActions>
            </Dialog>
        ),
    };
}
