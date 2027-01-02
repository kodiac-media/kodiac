import type { TitleRowBlockData } from "@src/blocks.generated";
import { genreMessages } from "@src/library/genreMessages";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

const kindMessages = defineMessages({
    movies: { id: "titleRow.movies", defaultMessage: "Movies" },
    series: { id: "titleRow.series", defaultMessage: "Series" },
    anime: { id: "titleRow.anime", defaultMessage: "Anime" },
});

interface TitleRowHeadingProps {
    data: Pick<TitleRowBlockData, "content" | "selection" | "showRanks" | "headingDe" | "headingEn">;
    /** Name of the last watched title */
    watchedTitle?: string;
}

/** The heading of the admin, otherwise one that fits the content. */
export const TitleRowHeading = ({ data: { content, selection, showRanks, headingDe, headingEn }, watchedTitle }: TitleRowHeadingProps) => {
    const intl = useIntl();
    const heading = intl.locale === "de" ? headingDe : headingEn;
    if (heading) {
        return heading;
    }
    switch (content) {
        case "continueWatching":
            return <FormattedMessage id="titleRow.continueWatching" defaultMessage="Continue watching" />;
        case "watchlist":
            return <FormattedMessage id="titleRow.watchlist" defaultMessage="My list" />;
        case "recommendation":
            return watchedTitle ? (
                <FormattedMessage id="titleRow.becauseWatched" defaultMessage="Because you watched {title}" values={{ title: watchedTitle }} />
            ) : (
                <FormattedMessage id="titleRow.recommendation" defaultMessage="Recommended for you" />
            );
        case "upcomingEpisodes":
            return <FormattedMessage id="titleRow.upcomingEpisodes" defaultMessage="New episodes soon" />;
        default:
    }
    const { source, kind, genre, count } = selection;
    const topic = genre ? intl.formatMessage(genreMessages[genre]) : kind && intl.formatMessage(kindMessages[kind]);
    if (source === "bestRated") {
        return showRanks ? (
            topic ? (
                <FormattedMessage id="titleRow.topOf" defaultMessage="Top {count}: {topic}" values={{ count, topic }} />
            ) : (
                <FormattedMessage id="titleRow.top" defaultMessage="Top {count} at home" values={{ count }} />
            )
        ) : topic ? (
            <FormattedMessage id="titleRow.bestRatedOf" defaultMessage="Top rated: {topic}" values={{ topic }} />
        ) : (
            <FormattedMessage id="titleRow.bestRated" defaultMessage="Top rated" />
        );
    }
    if (source === "newest") {
        return topic ? (
            <FormattedMessage id="titleRow.newestOf" defaultMessage="Recently added: {topic}" values={{ topic }} />
        ) : (
            <FormattedMessage id="titleRow.newest" defaultMessage="Recently added" />
        );
    }
    return topic && source !== "manual" ? topic : <FormattedMessage id="titleRow.titles" defaultMessage="Discover" />;
};
