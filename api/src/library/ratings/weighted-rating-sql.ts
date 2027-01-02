import { RatingSource } from "../entities/library.enums";

/** MDBList allows to keep ratings for 7 days */
export const RATINGS_EXPIRE_AFTER_DAYS = 7;

// Added to the votes of every title, so that a single vote with 10 points is not enough for the top
const AVERAGE_RATING = 6.5;
const ASSUMED_VOTE_COUNT = 50;
// Only critics vote here, so even well-known titles have less than 100 votes
const ASSUMED_CRITIC_COUNT = 5;
const criticSources = [RatingSource.metacritic, RatingSource.rottenTomatoes];

/**
 * Returns the main rating of a title on a scale of 10, weighted by its votes. As in `RatingsService.getMainRating`, the one of
 * TMDB replaces it if it is missing or expired.
 */
export function getWeightedRatingSql(alias: string, mainSource: RatingSource): string {
    const assumedCount = `(case when "source" in (${criticSources.map((source) => `'${source}'`).join(", ")}) then ${ASSUMED_CRITIC_COUNT} else ${ASSUMED_VOTE_COUNT} end)`;
    // Without a known number of votes, the rating counts as much as the average
    const voteCount = `coalesce("voteCount", ${assumedCount})`;
    return `(select ("value" * 10 / "scale" * ${voteCount} + ${AVERAGE_RATING} * ${assumedCount}) / (${voteCount} + ${assumedCount})
        from "TitleRating" where "title" = ${alias}."id" and ("source" = '${RatingSource.tmdb}'
            or ("source" = '${mainSource}' and "loadedAt" >= now() - interval '${RATINGS_EXPIRE_AFTER_DAYS} days'))
        order by "source" = '${RatingSource.tmdb}' limit 1)`;
}
