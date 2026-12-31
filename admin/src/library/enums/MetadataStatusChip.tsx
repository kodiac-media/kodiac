import { Chip, type ChipProps } from "@mui/material";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLMetadataStatus } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

const { Component: MetadataStatus, messageDescriptorMap } = createTranslatableEnum<GQLMetadataStatus>({
    pending: defineMessage({ id: "library.metadataStatus.pending", defaultMessage: "Not loaded" }),
    matched: defineMessage({ id: "library.metadataStatus.matched", defaultMessage: "Found" }),
    notFound: defineMessage({ id: "library.metadataStatus.notFound", defaultMessage: "Not recognized" }),
    failed: defineMessage({ id: "library.metadataStatus.failed", defaultMessage: "Loading failed" }),
});

export { MetadataStatus, messageDescriptorMap as metadataStatusMessageDescriptorMap };

const colors: Record<GQLMetadataStatus, ChipProps["color"]> = {
    pending: "default",
    matched: "success",
    notFound: "warning",
    failed: "error",
};

export function MetadataStatusChip({ value }: { value: GQLMetadataStatus }) {
    return <Chip color={colors[value]} label={<MetadataStatus value={value} />} />;
}
