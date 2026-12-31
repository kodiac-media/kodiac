import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLVideoQuality } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { Component: VideoQuality, messageDescriptorMap: videoQualityMessageDescriptorMap } = createTranslatableEnum<GQLVideoQuality>({
    uhd: defineMessage({ id: "library.videoQuality.uhd", defaultMessage: "4K" }),
    fullHd: defineMessage({ id: "library.videoQuality.fullHd", defaultMessage: "1080p" }),
    hd: defineMessage({ id: "library.videoQuality.hd", defaultMessage: "720p" }),
    sd: defineMessage({ id: "library.videoQuality.sd", defaultMessage: "SD" }),
});
