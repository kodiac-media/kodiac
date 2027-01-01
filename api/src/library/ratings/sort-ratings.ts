import { RatingSource } from "../entities/library.enums";

const order = Object.values(RatingSource);

/** Puts the main rating first, which is the one of TMDB if the chosen source is missing. */
export function sortRatings<Rating extends { source: RatingSource }>(ratings: Rating[], mainSource: RatingSource): Rating[] {
    const main = ratings.find(({ source }) => source === mainSource) ?? ratings.find(({ source }) => source === RatingSource.tmdb);
    const others = ratings.filter((rating) => rating !== main).sort((a, b) => order.indexOf(a.source) - order.indexOf(b.source));
    return main ? [main, ...others] : others;
}
