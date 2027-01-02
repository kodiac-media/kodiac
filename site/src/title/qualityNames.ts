import type { GQLDynamicRange, GQLVideoQuality } from "@src/graphql.generated";

export const qualityNames: Record<GQLVideoQuality, string> = { uhd: "4K", fullHd: "1080p", hd: "720p", sd: "SD" };

export const dynamicRangeNames: Record<GQLDynamicRange, string | null> = {
    sdr: null,
    hdr10: "HDR10",
    hlg: "HLG",
    dolbyVision: "Dolby Vision",
};
