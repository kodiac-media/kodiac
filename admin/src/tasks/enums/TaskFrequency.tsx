import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTaskFrequency } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { options: taskFrequencyOptions } = createTranslatableEnum<GQLTaskFrequency>({
    off: defineMessage({ id: "tasks.taskFrequency.off", defaultMessage: "Only by hand" }),
    interval: defineMessage({ id: "tasks.taskFrequency.interval", defaultMessage: "Several times a day" }),
    daily: defineMessage({ id: "tasks.taskFrequency.daily", defaultMessage: "Daily" }),
    weekly: defineMessage({ id: "tasks.taskFrequency.weekly", defaultMessage: "Weekly" }),
});
