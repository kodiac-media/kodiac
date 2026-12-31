import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLGenre } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { messageDescriptorMap: genreMessageDescriptorMap } = createTranslatableEnum<GQLGenre>({
    action: defineMessage({ id: "library.genre.action", defaultMessage: "Action" }),
    adventure: defineMessage({ id: "library.genre.adventure", defaultMessage: "Adventure" }),
    animation: defineMessage({ id: "library.genre.animation", defaultMessage: "Animation" }),
    comedy: defineMessage({ id: "library.genre.comedy", defaultMessage: "Comedy" }),
    crime: defineMessage({ id: "library.genre.crime", defaultMessage: "Crime" }),
    documentary: defineMessage({ id: "library.genre.documentary", defaultMessage: "Documentary" }),
    drama: defineMessage({ id: "library.genre.drama", defaultMessage: "Drama" }),
    family: defineMessage({ id: "library.genre.family", defaultMessage: "Family" }),
    fantasy: defineMessage({ id: "library.genre.fantasy", defaultMessage: "Fantasy" }),
    history: defineMessage({ id: "library.genre.history", defaultMessage: "History" }),
    horror: defineMessage({ id: "library.genre.horror", defaultMessage: "Horror" }),
    kids: defineMessage({ id: "library.genre.kids", defaultMessage: "Kids" }),
    music: defineMessage({ id: "library.genre.music", defaultMessage: "Music" }),
    mystery: defineMessage({ id: "library.genre.mystery", defaultMessage: "Mystery" }),
    news: defineMessage({ id: "library.genre.news", defaultMessage: "News" }),
    reality: defineMessage({ id: "library.genre.reality", defaultMessage: "Reality" }),
    romance: defineMessage({ id: "library.genre.romance", defaultMessage: "Romance" }),
    scienceFiction: defineMessage({ id: "library.genre.scienceFiction", defaultMessage: "Science fiction" }),
    soap: defineMessage({ id: "library.genre.soap", defaultMessage: "Soap" }),
    talk: defineMessage({ id: "library.genre.talk", defaultMessage: "Talk show" }),
    thriller: defineMessage({ id: "library.genre.thriller", defaultMessage: "Thriller" }),
    war: defineMessage({ id: "library.genre.war", defaultMessage: "War" }),
    western: defineMessage({ id: "library.genre.western", defaultMessage: "Western" }),
});
