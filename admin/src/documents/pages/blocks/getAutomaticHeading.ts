import type { TitleRowBlockData } from "@src/blocks.generated";
import { genreMessageDescriptorMap } from "@src/library/enums/Genre";
import { defineMessages, type IntlShape } from "react-intl";

import { titleKindMessages } from "./TitleSelectionBlock";

const messages = defineMessages({
    becauseWatched: { id: "titleRowBlock.automaticHeading.becauseWatched", defaultMessage: "Because you watched {title}" },
    bestRated: { id: "titleRowBlock.automaticHeading.bestRated", defaultMessage: "Top rated" },
    bestRatedOf: { id: "titleRowBlock.automaticHeading.bestRatedOf", defaultMessage: "Top rated: {topic}" },
    continueWatching: { id: "titleRowBlock.automaticHeading.continueWatching", defaultMessage: "Continue watching" },
    newest: { id: "titleRowBlock.automaticHeading.newest", defaultMessage: "Recently added" },
    newestOf: { id: "titleRowBlock.automaticHeading.newestOf", defaultMessage: "Recently added: {topic}" },
    titles: { id: "titleRowBlock.automaticHeading.titles", defaultMessage: "Discover" },
    top: { id: "titleRowBlock.automaticHeading.top", defaultMessage: "Top {count} at home" },
    topOf: { id: "titleRowBlock.automaticHeading.topOf", defaultMessage: "Top {count}: {topic}" },
    upcomingEpisodes: { id: "titleRowBlock.automaticHeading.upcomingEpisodes", defaultMessage: "New episodes soon" },
    watchlist: { id: "titleRowBlock.automaticHeading.watchlist", defaultMessage: "My list" },
});

/** The heading that the site shows for a row without its own one. Has the same rules as `TitleRowHeading` of the site. */
export function getAutomaticHeading(
    intl: IntlShape,
    { content, selection: { source, kind, genre, count }, showRanks }: Pick<TitleRowBlockData, "content" | "selection" | "showRanks">,
): string {
    switch (content) {
        case "continueWatching":
            return intl.formatMessage(messages.continueWatching);
        case "watchlist":
            return intl.formatMessage(messages.watchlist);
        case "recommendation":
            // Only the site knows what the viewer has watched
            return intl.formatMessage(messages.becauseWatched, { title: "…" });
        case "upcomingEpisodes":
            return intl.formatMessage(messages.upcomingEpisodes);
        default:
    }
    const topic = genre ? intl.formatMessage(genreMessageDescriptorMap[genre]) : kind && intl.formatMessage(titleKindMessages[kind]);
    if (source === "bestRated" && showRanks) {
        return topic ? intl.formatMessage(messages.topOf, { count, topic }) : intl.formatMessage(messages.top, { count });
    }
    if (source === "bestRated") {
        return topic ? intl.formatMessage(messages.bestRatedOf, { topic }) : intl.formatMessage(messages.bestRated);
    }
    if (source === "newest") {
        return topic ? intl.formatMessage(messages.newestOf, { topic }) : intl.formatMessage(messages.newest);
    }
    return topic && source !== "manual" ? topic : intl.formatMessage(messages.titles);
}
