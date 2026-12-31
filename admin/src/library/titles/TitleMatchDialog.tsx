import { Dialog } from "@dextinity/admin";
import { DialogContent } from "@mui/material";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { FormattedMessage } from "react-intl";

import { TitleMatch } from "./TitleMatch";

interface TitleMatchDialogProps {
    title: { id: string; name: string };
    onClose: () => void;
    onMatched: () => void;
}

export function TitleMatchDialog({ title: { id, name }, onClose, onMatched }: TitleMatchDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.titleMatchDialog.title" defaultMessage="Reassign “{name}”" values={{ name }} />}
        >
            <DialogContent sx={{ minHeight: 400 }}>
                <TitleMatch
                    id={id}
                    onMatched={() => {
                        onClose();
                        onMatched();
                        showSuccess(<FormattedMessage id="library.titleMatchDialog.saved" defaultMessage="“{name}” reassigned" values={{ name }} />);
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}
