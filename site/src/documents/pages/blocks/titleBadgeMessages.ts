import type { GQLTitleBadge } from "@src/graphql.generated";
import { defineMessages, type MessageDescriptor } from "react-intl";

export const titleBadgeMessages: Record<GQLTitleBadge, MessageDescriptor> = defineMessages({
    newEpisodes: { id: "titleBadge.newEpisodes", defaultMessage: "New episodes" },
    recentlyAdded: { id: "titleBadge.recentlyAdded", defaultMessage: "Recently added" },
    topRated: { id: "titleBadge.topRated", defaultMessage: "Top rated" },
});
