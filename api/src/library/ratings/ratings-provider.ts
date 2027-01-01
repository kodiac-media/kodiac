import type { RatingSource, TitleType } from "../entities/library.enums";

export interface LoadedRating {
    source: RatingSource;
    value: number;
    /** Best possible value */
    scale: number;
    voteCount: number | null;
}

export interface LoadedRatings {
    /** By IMDb ID. Titles that the provider does not know are missing. */
    ratings: Map<string, LoadedRating[]>;
    /** No more requests are possible today */
    isLimitReached: boolean;
}

export class RatingsKeyRejectedError extends Error {}

/** The daily limit was already used up before the request. */
export class RatingsLimitReachedError extends Error {}

/** Source of ratings from several websites. Its errors must not contain the key, because they are logged. */
export abstract class RatingsProvider {
    /** Shown next to the ratings */
    abstract readonly name: string;
    abstract readonly url: string;
    abstract readonly maxTitlesPerRequest: number;

    abstract isConfigured(): Promise<boolean>;
    abstract isKeyValid(key: string): Promise<boolean>;
    abstract getRatings(type: TitleType, imdbIds: string[], signal: AbortSignal): Promise<LoadedRatings>;
}
