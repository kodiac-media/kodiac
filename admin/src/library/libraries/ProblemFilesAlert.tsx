import { Alert, Button, Dialog } from "@dextinity/admin";
import { DialogContent } from "@mui/material";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { ProblemFilesGrid } from "./ProblemFilesGrid";

export function ProblemFilesAlert({ libraryId, count }: { libraryId: string; count: number }) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Alert
                severity="warning"
                sx={{ marginBottom: 4 }}
                action={
                    <Button variant="textDark" onClick={() => setOpen(true)}>
                        <FormattedMessage id="library.problemFiles.show" defaultMessage="Show files" />
                    </Button>
                }
            >
                <FormattedMessage
                    id="library.problemFiles.message"
                    defaultMessage="{count, plural, one {# file} other {# files}} could not be processed during the scan."
                    values={{ count }}
                />
            </Alert>
            <Dialog
                open={open}
                onClose={() => setOpen(false)}
                maxWidth="lg"
                fullWidth
                title={<FormattedMessage id="library.problemFiles.title" defaultMessage="Files that could not be processed" />}
            >
                <DialogContent sx={{ height: 480 }}>
                    <ProblemFilesGrid libraryId={libraryId} />
                </DialogContent>
            </Dialog>
        </>
    );
}
