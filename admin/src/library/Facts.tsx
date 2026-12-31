import { Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import type { ReactNode } from "react";

/** A label with its value. Use it inside `Facts` or `FactsGrid`. */
export function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
    return (
        <div>
            <Typography component="dt" variant="body2" color="textSecondary" sx={{ fontWeight: 400 }}>
                {label}
            </Typography>
            <Value variant="body2">{children}</Value>
        </div>
    );
}

export const Facts = styled("dl")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    gap: theme.spacing(3, 5),
    margin: 0,
    [theme.breakpoints.up("md")]: { columnGap: theme.spacing(8) },
}));

export const FactsGrid = styled(Facts)({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
});

const Value = styled((props) => <Typography component="dd" {...props} />)({
    margin: 0,
    overflowWrap: "anywhere",
}) as typeof Typography;
