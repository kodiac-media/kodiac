import type { TitleSelectionBlockData } from "@src/blocks.generated";
import { defineMessages, type MessageDescriptor } from "react-intl";

/** Tells viewers why they see these titles. */
export const titleSelectionMessages: Record<TitleSelectionBlockData["source"], MessageDescriptor> = defineMessages({
    newest: { id: "titleSelection.newest", defaultMessage: "Recently added" },
    bestRated: { id: "titleSelection.bestRated", defaultMessage: "Top rated" },
    random: { id: "titleSelection.random", defaultMessage: "Rediscover" },
    manual: { id: "titleSelection.manual", defaultMessage: "Recommended" },
});
