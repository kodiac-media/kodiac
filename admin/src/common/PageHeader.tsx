import { FillSpace, StackToolbar, ToolbarActions, ToolbarBackButton, ToolbarItem } from "@dextinity/admin";
import { Typography } from "@mui/material";
import type { ReactNode } from "react";

interface PageHeaderProps {
    title: ReactNode;
    status?: ReactNode;
    actions?: ReactNode;
    /** For pages that are opened from the menu */
    isTopLevel?: boolean;
}

export function PageHeader({ title, status, actions, isTopLevel = false }: PageHeaderProps) {
    return (
        // The breadcrumbs would only repeat the title
        <StackToolbar hideTopBar={isTopLevel}>
            {!isTopLevel && <ToolbarBackButton />}
            <ToolbarItem>
                <Typography variant="h4">{title}</Typography>
            </ToolbarItem>
            {status && <ToolbarItem>{status}</ToolbarItem>}
            <FillSpace />
            {actions && <ToolbarActions>{actions}</ToolbarActions>}
        </StackToolbar>
    );
}
