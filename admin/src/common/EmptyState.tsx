import { Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import type { ReactNode } from "react";

interface EmptyStateProps {
    icon: ReactNode;
    title: ReactNode;
    description: ReactNode;
    action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
    return (
        <Root>
            <Icon>{icon}</Icon>
            <Typography variant="h5">{title}</Typography>
            <Typography color="textSecondary">{description}</Typography>
            {action}
        </Root>
    );
}

const Root = styled("div")(({ theme }) => ({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing(3),
    height: "100%",
    padding: theme.spacing(8, 4),
    textAlign: "center",
    // The overlay of the data grid lets clicks through
    pointerEvents: "auto",
}));

const Icon = styled("div")(({ theme }) => ({
    display: "flex",
    color: theme.palette.primary.main,
    "& .MuiSvgIcon-root": { fontSize: 40 },
}));
