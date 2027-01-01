import type { GQLRatingSource } from "@src/graphql.generated";

interface RatingIcon {
    name: string;
    /** Width divided by height */
    aspectRatio: number;
    color?: string;
}

interface Rating {
    source: GQLRatingSource;
    value: number;
    scale: number;
}

/** Some sources have another icon or color for bad ratings. The limits are the ones of the source. */
export function getRatingIcon({ source, value, scale }: Rating): RatingIcon {
    const percentage = (value / scale) * 100;
    switch (source) {
        case "imdb":
            return { name: "imdb", aspectRatio: 34 / 20 };
        case "rottenTomatoes":
            return { name: percentage >= 60 ? "tomato" : "tomato-splat", aspectRatio: 1 };
        case "rottenTomatoesAudience":
            return { name: percentage >= 60 ? "popcorn" : "popcorn-tipped", aspectRatio: 1 };
        case "metacritic":
            return { name: "metacritic", aspectRatio: 1, color: percentage >= 61 ? "#66cc33" : percentage >= 40 ? "#ffcc33" : "#ff5a4f" };
        case "letterboxd":
            return { name: "letterboxd", aspectRatio: 32 / 20 };
        case "trakt":
            return { name: "trakt", aspectRatio: 1 };
        case "myAnimeList":
            return { name: "my-anime-list", aspectRatio: 32 / 20 };
        case "tmdb":
            return { name: "tmdb", aspectRatio: 39 / 20 };
    }
}
