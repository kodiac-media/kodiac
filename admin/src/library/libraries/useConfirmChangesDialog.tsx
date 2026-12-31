import { Alert, Button, Dialog, messages } from "@dextinity/admin";
import { DialogActions, DialogContent, Stack, Typography } from "@mui/material";
import type { GQLLibraryType } from "@src/graphql.generated";
import { type ReactNode, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

export class ChangesCanceledError extends Error {}

interface LibraryValues {
    name: string;
    type: GQLLibraryType;
    folders: string[];
}

interface Confirmation {
    libraryName: string;
    hasNewType: boolean;
    removedFolders: string[];
    resolve: (isConfirmed: boolean) => void;
}

interface ConfirmChangesDialogApi {
    /** Opens the dialog if titles can be lost, and waits for the decision. */
    confirmChanges: (current: LibraryValues, changed: LibraryValues) => Promise<boolean>;
    confirmChangesDialog: ReactNode;
}

export function useConfirmChangesDialog(): ConfirmChangesDialogApi {
    const intl = useIntl();
    const [open, setOpen] = useState(false);
    // Stays set while the dialog fades out
    const [confirmation, setConfirmation] = useState<Confirmation>();
    const { libraryName, hasNewType, removedFolders = [] } = confirmation ?? {};

    const close = (isConfirmed: boolean) => {
        setOpen(false);
        confirmation?.resolve(isConfirmed);
    };

    return {
        confirmChanges: async (current, changed) => {
            const hasNewType = changed.type !== current.type;
            const removedFolders = current.folders.filter((folder) => !changed.folders.includes(folder));
            if (!hasNewType && removedFolders.length === 0) {
                return true;
            }
            return new Promise((resolve) => {
                setConfirmation({ libraryName: current.name, hasNewType, removedFolders, resolve });
                setOpen(true);
            });
        },
        confirmChangesDialog: (
            <Dialog
                open={open}
                onClose={() => close(false)}
                title={
                    hasNewType ? (
                        <FormattedMessage
                            id="library.confirmChangesDialog.typeTitle"
                            defaultMessage="Change type of “{name}”?"
                            values={{ name: libraryName }}
                        />
                    ) : (
                        <FormattedMessage
                            id="library.confirmChangesDialog.foldersTitle"
                            defaultMessage="Remove {count, plural, one {folder} other {# folders}} from “{name}”?"
                            values={{ name: libraryName, count: removedFolders.length }}
                        />
                    )
                }
            >
                <DialogContent>
                    <Stack spacing={4}>
                        <Typography>
                            {hasNewType ? (
                                <FormattedMessage
                                    id="library.confirmChangesDialog.typeDescription"
                                    defaultMessage="Kodiac scans the library again and reads all file names with the new type. Titles that stay the same keep everything. The files on the disk are not changed."
                                />
                            ) : (
                                <FormattedMessage
                                    id="library.confirmChangesDialog.foldersDescription"
                                    defaultMessage="Kodiac scans the library again. The files on the disk are not changed."
                                />
                            )}
                        </Typography>
                        {hasNewType && (
                            <Alert severity="warning">
                                <FormattedMessage
                                    id="library.confirmChangesDialog.typeWarning"
                                    defaultMessage="If a movie becomes a series or the other way round, its manual changes, assignment and playback states are lost."
                                />
                            </Alert>
                        )}
                        {removedFolders.length > 0 && (
                            <Alert severity="warning">
                                <FormattedMessage
                                    id="library.confirmChangesDialog.foldersWarning"
                                    defaultMessage="Titles that are only in {folders} are removed from the library, with their manual changes and playback states."
                                    values={{ folders: intl.formatList(removedFolders, { type: "disjunction" }) }}
                                />
                            </Alert>
                        )}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button variant="textDark" onClick={() => close(false)}>
                        <FormattedMessage {...messages.cancel} />
                    </Button>
                    <Button onClick={() => close(true)}>
                        {hasNewType ? (
                            <FormattedMessage id="library.confirmChangesDialog.changeType" defaultMessage="Change type" />
                        ) : (
                            <FormattedMessage {...messages.remove} />
                        )}
                    </Button>
                </DialogActions>
            </Dialog>
        ),
    };
}
