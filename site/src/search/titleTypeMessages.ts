import type { GQLTitleType } from "@src/graphql.generated";
import { defineMessages, type MessageDescriptor } from "react-intl";

export const titleTypeMessages: Record<GQLTitleType, MessageDescriptor> = defineMessages({
    movie: { id: "search.type.movie", defaultMessage: "Movie" },
    series: { id: "search.type.series", defaultMessage: "Series" },
});
