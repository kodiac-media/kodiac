import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTitleType } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { Component: TitleType, messageDescriptorMap: titleTypeMessageDescriptorMap } = createTranslatableEnum<GQLTitleType>({
    movie: defineMessage({ id: "library.titleType.movie", defaultMessage: "Movie" }),
    series: defineMessage({ id: "library.titleType.series", defaultMessage: "Series" }),
});
