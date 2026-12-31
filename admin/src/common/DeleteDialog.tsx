import { Alert, Button, Dialog, messages } from "@dextinity/admin";
import { Delete } from "@dextinity/admin-icons";
import { DialogActions, DialogContent, List, ListItem, ListItemText, Typography } from "@mui/material";
import { alpha, styled } from "@mui/material/styles";
import { Fragment, type ReactNode, useState } from "react";
import { FormattedMessage } from "react-intl";

import { ApiErrorReason } from "./feedback/apiError";

interface DeletedItems {
    count: number;
    /** Includes the count, for example "3 movies" */
    label: ReactNode;
    /** One sentence about what else is lost with them */
    description: ReactNode;
}

interface DeleteDialogProps {
    open: boolean;
    /** The way it is written inside a sentence: "Delete library “Movies”?" */
    entityName: ReactNode;
    objectName: string;
    /** What is deleted together with the object */
    deletedItems?: DeletedItems[];
    /** What stays, if users could expect that it is deleted */
    note?: ReactNode;
    /** The dialog stays open and shows the reason if this throws. */
    onDelete: () => Promise<unknown>;
    onClose: () => void;
}

export function DeleteDialog({ open, entityName, objectName, deletedItems = [], note, onDelete, onClose }: DeleteDialogProps) {
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState<unknown>();
    const shownItems = deletedItems.filter(({ count }) => count > 0);

    const handleClose = () => {
        if (!isDeleting) {
            setError(undefined);
            onClose();
        }
    };

    const handleDelete = async () => {
        // The button can still be clicked while the dialog fades out
        if (!open || isDeleting) {
            return;
        }
        setIsDeleting(true);
        setError(undefined);
        try {
            await onDelete();
        } catch (error) {
            setError(error);
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            title={
                <FormattedMessage
                    id="common.deleteDialog.title"
                    defaultMessage="Delete {entityName} “{objectName}”?"
                    values={{ entityName: <Fragment key="entityName">{entityName}</Fragment>, objectName }}
                />
            }
        >
            {(error !== undefined || shownItems.length > 0 || note) && (
                <Content>
                    {error !== undefined && (
                        <Alert severity="error">
                            <ApiErrorReason error={error} />
                        </Alert>
                    )}
                    {shownItems.length > 0 && (
                        <div>
                            <GroupHeading variant="subtitle2">
                                <GroupIcon>
                                    <Delete fontSize="small" />
                                </GroupIcon>
                                <FormattedMessage id="common.deleteDialog.deleted" defaultMessage="Deleted" />
                            </GroupHeading>
                            <ItemList disablePadding>
                                {shownItems.map(({ label, description }, index) => (
                                    <ListItem key={index} divider={index < shownItems.length - 1}>
                                        <ListItemText primary={label} secondary={description} />
                                    </ListItem>
                                ))}
                            </ItemList>
                        </div>
                    )}
                    {note && <Typography>{note}</Typography>}
                </Content>
            )}
            <DialogActions>
                <Button variant="textDark" onClick={handleClose} disabled={isDeleting}>
                    <FormattedMessage {...messages.cancel} />
                </Button>
                <Button variant="destructive" startIcon={<Delete />} loading={isDeleting} onClick={handleDelete}>
                    <FormattedMessage
                        id="common.deleteDialog.delete"
                        defaultMessage="Delete {entityName}"
                        values={{ entityName: <Fragment key="entityName">{entityName}</Fragment> }}
                    />
                </Button>
            </DialogActions>
        </Dialog>
    );
}

const Content = styled(DialogContent)(({ theme }) => ({
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(4),
}));

const GroupHeading = styled(Typography)(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(2),
    marginBottom: theme.spacing(2),
    color: theme.palette.error.dark,
    fontWeight: 600,
}));

const GroupIcon = styled("span")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: "50%",
    backgroundColor: alpha(theme.palette.error.main, 0.15),
}));

const ItemList = styled(List)(({ theme }) => ({
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.background.paper,
}));
