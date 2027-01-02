import { Dialog } from "@dextinity/admin";
import { DialogContent } from "@mui/material";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { FormattedMessage } from "react-intl";

import { TitleMatch } from "./TitleMatch";

interface TitleMatchDialogProps {
    title: { id: string; name: string };
    onClose: () => void;
    onMatched: () => void;
    /** The title does not exist anymore, because its file belongs to another one. Default: `onMatched` */
    onMoved?: () => void;
}

export function TitleMatchDialog({ title: { id, name }, onClose, onMatched, onMoved = onMatched }: TitleMatchDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();
    const showReassigned = () =>
        showSuccess(<FormattedMessage id="library.titleMatchDialog.saved" defaultMessage="“{name}” reassigned" values={{ name }} />);

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.titleMatchDialog.title" defaultMessage="Reassign “{name}”" values={{ name }} />}
        >
            <DialogContent sx={{ height: 640 }}>
                <TitleMatch
                    id={id}
                    onMatched={() => {
                        onClose();
                        onMatched();
                        showReassigned();
                    }}
                    onMoved={() => {
                        onClose();
                        onMoved();
                        showReassigned();
                    }}
                    onReset={() => {
                        onClose();
                        onMatched();
                        showSuccess(
                            <FormattedMessage
                                id="library.titleMatchDialog.reset"
                                defaultMessage="Scan started, which recognizes “{name}” automatically"
                                values={{ name }}
                            />,
                        );
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}
