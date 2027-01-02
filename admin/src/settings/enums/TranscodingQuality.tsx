import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTranscodingQuality } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { options: transcodingQualityOptions } = createTranslatableEnum<GQLTranscodingQuality>({
    high: defineMessage({ id: "settings.transcodingQuality.high", defaultMessage: "High" }),
    balanced: defineMessage({ id: "settings.transcodingQuality.balanced", defaultMessage: "Balanced" }),
    dataSaver: defineMessage({ id: "settings.transcodingQuality.dataSaver", defaultMessage: "Data saver" }),
});
