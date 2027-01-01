import type { GQLGenre } from "@src/graphql.generated";
import { defineMessages, type MessageDescriptor } from "react-intl";

export const genreMessages: Record<GQLGenre, MessageDescriptor> = defineMessages({
    action: { id: "genre.action", defaultMessage: "Action" },
    adventure: { id: "genre.adventure", defaultMessage: "Adventure" },
    animation: { id: "genre.animation", defaultMessage: "Animation" },
    comedy: { id: "genre.comedy", defaultMessage: "Comedy" },
    crime: { id: "genre.crime", defaultMessage: "Crime" },
    documentary: { id: "genre.documentary", defaultMessage: "Documentary" },
    drama: { id: "genre.drama", defaultMessage: "Drama" },
    family: { id: "genre.family", defaultMessage: "Family" },
    fantasy: { id: "genre.fantasy", defaultMessage: "Fantasy" },
    history: { id: "genre.history", defaultMessage: "History" },
    horror: { id: "genre.horror", defaultMessage: "Horror" },
    kids: { id: "genre.kids", defaultMessage: "Kids" },
    music: { id: "genre.music", defaultMessage: "Music" },
    mystery: { id: "genre.mystery", defaultMessage: "Mystery" },
    news: { id: "genre.news", defaultMessage: "News" },
    reality: { id: "genre.reality", defaultMessage: "Reality" },
    romance: { id: "genre.romance", defaultMessage: "Romance" },
    scienceFiction: { id: "genre.scienceFiction", defaultMessage: "Science fiction" },
    soap: { id: "genre.soap", defaultMessage: "Soap" },
    talk: { id: "genre.talk", defaultMessage: "Talk show" },
    thriller: { id: "genre.thriller", defaultMessage: "Thriller" },
    war: { id: "genre.war", defaultMessage: "War" },
    western: { id: "genre.western", defaultMessage: "Western" },
});
