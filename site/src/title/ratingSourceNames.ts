import type { GQLRatingSource } from "@src/graphql.generated";
import { defineMessages, type MessageDescriptor } from "react-intl";

export const ratingSourceNames: Record<GQLRatingSource, MessageDescriptor> = defineMessages({
    imdb: { id: "title.ratingSource.imdb", defaultMessage: "IMDb" },
    rottenTomatoes: { id: "title.ratingSource.rottenTomatoes", defaultMessage: "Rotten Tomatoes" },
    rottenTomatoesAudience: { id: "title.ratingSource.rottenTomatoesAudience", defaultMessage: "Rotten Tomatoes (audience)" },
    metacritic: { id: "title.ratingSource.metacritic", defaultMessage: "Metacritic" },
    letterboxd: { id: "title.ratingSource.letterboxd", defaultMessage: "Letterboxd" },
    trakt: { id: "title.ratingSource.trakt", defaultMessage: "Trakt" },
    myAnimeList: { id: "title.ratingSource.myAnimeList", defaultMessage: "MyAnimeList" },
    tmdb: { id: "title.ratingSource.tmdb", defaultMessage: "TMDB" },
});
