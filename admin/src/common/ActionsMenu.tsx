import { Button, messages, Tooltip } from "@dextinity/admin";
import { Delete, MoreVertical } from "@dextinity/admin-icons";
import { Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem } from "@mui/material";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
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
    /** For the header of a page, where the three dots alone are easy to miss */
    hasLabel?: boolean;
}

/** Add this to the root of a card, so that a right-click on it opens its `ActionsMenu`. Grid rows don't need it. */
export const contextMenuArea = { "data-context-menu-area": true };
const CONTEXT_MENU_AREA_SELECTOR = "[data-context-menu-area], .MuiDataGrid-row";

export function ActionsMenu({ actions, onDelete, hasLabel = false }: ActionsMenuProps) {
    const menuId = useId();
    const buttonRef = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    // Stays set while the menu fades out, otherwise it would jump to the button
    const [pointerPosition, setPointerPosition] = useState<{ left: number; top: number }>();
    // Lists contain hundreds of menus, so they are only rendered when they are needed
    const [wasOpened, setWasOpened] = useState(false);
    if (open && !wasOpened) {
        setWasOpened(true);
    }
    const close = () => setOpen(false);
    const label = useIntl().formatMessage({ id: "common.actionsMenu.moreActions", defaultMessage: "More actions" });

    useEffect(() => {
        const area = buttonRef.current?.closest<HTMLElement>(CONTEXT_MENU_AREA_SELECTOR);
        const openAtPointer = (event: MouseEvent) => {
            event.preventDefault();
            setPointerPosition({ left: event.clientX, top: event.clientY });
            setOpen(true);
        };
        area?.addEventListener("contextmenu", openAtPointer);
        return () => area?.removeEventListener("contextmenu", openAtPointer);
    }, []);

    const closeAndRun = (action: () => void) => () => {
        close();
        action();
    };

    const buttonProps = {
        "aria-haspopup": "menu",
        "aria-controls": open ? menuId : undefined,
        "aria-expanded": open || undefined,
        onClick: () => {
            setPointerPosition(undefined);
            setOpen(true);
        },
    } as const;

    return (
        <>
            {hasLabel ? (
                <Button ref={buttonRef} aria-label={label} variant="textDark" responsive endIcon={<MoreVertical />} {...buttonProps}>
                    {label}
                </Button>
            ) : (
                <Tooltip title={label}>
                    <IconButton ref={buttonRef} aria-label={label} {...buttonProps}>
                        <MoreVertical />
                    </IconButton>
                </Tooltip>
            )}
            {wasOpened && (
                <Menu
                    id={menuId}
                    open={open}
                    onClose={close}
                    {...(pointerPosition
                        ? { anchorReference: "anchorPosition", anchorPosition: pointerPosition }
                        : {
                              anchorEl: () => buttonRef.current,
                              anchorOrigin: { vertical: "bottom", horizontal: "right" },
                              transformOrigin: { vertical: "top", horizontal: "right" },
                          })}
                    onContextMenu={(event) => {
                        event.preventDefault();
                        close();
                    }}
                    // The menu is in a portal, but React still passes its clicks on to the grid row, which would open the object
                    onClick={(event) => event.stopPropagation()}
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
            )}
        </>
    );
}
