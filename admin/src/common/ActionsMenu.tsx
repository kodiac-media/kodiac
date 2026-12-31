import { messages, Tooltip } from "@dextinity/admin";
import { Delete, MoreVertical } from "@dextinity/admin-icons";
import { Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem } from "@mui/material";
import { type ReactNode, useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

interface MenuAction {
    label: ReactNode;
    icon: ReactNode;
    onClick: () => void;
    disabled?: boolean;
}

interface ActionsMenuProps {
    actions: MenuAction[];
    /** Always the last item, in red */
    onDelete?: () => void;
}

export function ActionsMenu({ actions, onDelete }: ActionsMenuProps) {
    const menuId = useId();
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
    const open = anchorEl !== null;
    const label = useIntl().formatMessage({ id: "common.actionsMenu.moreActions", defaultMessage: "More actions" });

    const closeAndRun = (action: () => void) => () => {
        setAnchorEl(null);
        action();
    };

    return (
        <>
            <Tooltip title={label}>
                <IconButton
                    aria-label={label}
                    aria-haspopup="menu"
                    aria-controls={open ? menuId : undefined}
                    aria-expanded={open || undefined}
                    onClick={(event) => setAnchorEl(event.currentTarget)}
                >
                    <MoreVertical />
                </IconButton>
            </Tooltip>
            <Menu
                id={menuId}
                anchorEl={anchorEl}
                open={open}
                onClose={() => setAnchorEl(null)}
                // The menu is in a portal, but React still passes its clicks on to the grid row, which would open the object
                onClick={(event) => event.stopPropagation()}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                transformOrigin={{ vertical: "top", horizontal: "right" }}
            >
                {actions.map(({ label, icon, onClick, disabled }, index) => (
                    <MenuItem key={index} disabled={disabled} onClick={closeAndRun(onClick)}>
                        <ListItemIcon>{icon}</ListItemIcon>
                        <ListItemText>{label}</ListItemText>
                    </MenuItem>
                ))}
                {onDelete && <Divider />}
                {onDelete && (
                    <MenuItem sx={{ "&, .MuiListItemIcon-root": { color: "error.main" } }} onClick={closeAndRun(onDelete)}>
                        <ListItemIcon>
                            <Delete />
                        </ListItemIcon>
                        <ListItemText>
                            <FormattedMessage {...messages.delete} />
                        </ListItemText>
                    </MenuItem>
                )}
            </Menu>
        </>
    );
}
