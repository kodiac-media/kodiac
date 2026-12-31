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
