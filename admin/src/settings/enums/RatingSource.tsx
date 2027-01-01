import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLRatingSource } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { options: ratingSourceOptions } = createTranslatableEnum<GQLRatingSource>({
    imdb: defineMessage({ id: "settings.ratingSource.imdb", defaultMessage: "IMDb" }),
    rottenTomatoes: defineMessage({ id: "settings.ratingSource.rottenTomatoes", defaultMessage: "Rotten Tomatoes (critics)" }),
    rottenTomatoesAudience: defineMessage({ id: "settings.ratingSource.rottenTomatoesAudience", defaultMessage: "Rotten Tomatoes (audience)" }),
    metacritic: defineMessage({ id: "settings.ratingSource.metacritic", defaultMessage: "Metacritic" }),
    letterboxd: defineMessage({ id: "settings.ratingSource.letterboxd", defaultMessage: "Letterboxd" }),
    trakt: defineMessage({ id: "settings.ratingSource.trakt", defaultMessage: "Trakt" }),
    myAnimeList: defineMessage({ id: "settings.ratingSource.myAnimeList", defaultMessage: "MyAnimeList" }),
    tmdb: defineMessage({ id: "settings.ratingSource.tmdb", defaultMessage: "TMDB" }),
});
