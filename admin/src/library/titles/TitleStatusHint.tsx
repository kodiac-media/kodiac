import { StatusWarningSolid } from "@dextinity/admin-icons";
import { styled } from "@mui/material/styles";
import type { GQLMetadataStatus } from "@src/graphql.generated";

import { MetadataStatus } from "../enums/MetadataStatusChip";

export function hasMetadataProblem(status: GQLMetadataStatus): boolean {
    return status === "notFound" || status === "failed";
}

export function TitleStatusHint({ status }: { status: GQLMetadataStatus }) {
    return (
        <Root>
            <StatusWarningSolid color="warning" fontSize="inherit" />
            <MetadataStatus value={status} />
        </Root>
    );
}

const Root = styled("span")(({ theme }) => ({
    display: "inline-flex",
    alignItems: "center",
    gap: theme.spacing(1),
}));
