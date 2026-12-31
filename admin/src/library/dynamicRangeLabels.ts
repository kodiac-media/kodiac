import type { GQLDynamicRange } from "@src/graphql.generated";

export const dynamicRangeLabels: Record<GQLDynamicRange, string | undefined> = {
    sdr: undefined,
    hdr10: "HDR10",
    hlg: "HLG",
    dolbyVision: "Dolby Vision",
};
