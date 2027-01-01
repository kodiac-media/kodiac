import { Inject, Injectable } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { SettingsService } from "@src/settings/settings.service";
import { setTimeout as sleep } from "timers/promises";

import { RatingSource, TitleType } from "../entities/library.enums";
import { type LoadedRating, type LoadedRatings, RatingsKeyRejectedError, RatingsLimitReachedError, RatingsProvider } from "./ratings-provider";

const TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;
// MDBList also limits the requests per 5 minutes. A longer wait means that the daily limit is used up.
const MAX_RETRY_SECONDS = 5 * 60;

const sources: Record<string, { source: RatingSource; scale: number } | undefined> = {
    imdb: { source: RatingSource.imdb, scale: 10 },
    tomatoes: { source: RatingSource.rottenTomatoes, scale: 100 },
    // MDBList uses both names
    popcorn: { source: RatingSource.rottenTomatoesAudience, scale: 100 },
    tomatoesaudience: { source: RatingSource.rottenTomatoesAudience, scale: 100 },
    metacritic: { source: RatingSource.metacritic, scale: 100 },
    letterboxd: { source: RatingSource.letterboxd, scale: 5 },
    trakt: { source: RatingSource.trakt, scale: 100 },
    myanimelist: { source: RatingSource.myAnimeList, scale: 10 },
};

interface MdblistRating {
    source: string;
    value?: number | null;
    /** The value converted to a scale of 100 */
    score?: number | null;
    votes?: number | null;
}

interface MdblistTitle {
    ids?: { imdb?: string | null };
    ratings?: MdblistRating[] | null;
}

@Injectable()
export class MdblistProvider extends RatingsProvider {
    readonly name = "MDBList";
    readonly url = "https://mdblist.com";
    // The documentation allows 200, but other projects only use 100
    readonly maxTitlesPerRequest = 100;

    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly settingsService: SettingsService,
    ) {
        super();
    }

    async isConfigured(): Promise<boolean> {
        return Boolean(await this.getKey());
    }

    async isKeyValid(key: string): Promise<boolean> {
        const response = await this.request("/user", key);
        if (!response.ok && !isKeyRejected(response)) {
            throw new Error(`MDBList responded with ${response.status}`);
        }
        return response.ok;
    }

    async getRatings(type: TitleType, imdbIds: string[], signal: AbortSignal): Promise<LoadedRatings> {
        const key = await this.getKey();
        if (!key) {
            throw new Error("The API key for MDBList is missing");
        }

        for (let attempt = 1; ; attempt++) {
            const response = await this.request(`/imdb/${type === TitleType.movie ? "movie" : "show"}`, key, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ ids: imdbIds }),
                signal,
            });
            if (response.ok) {
                return { ratings: mapTitles(await response.json()), isLimitReached: hasNoRequestsLeft(response) };
            }
            if (isKeyRejected(response)) {
                throw new RatingsKeyRejectedError("MDBList rejected the API key");
            }
            if (response.status !== 429) {
                throw new Error(`MDBList responded with ${response.status}`);
            }
            const retrySeconds = Number(response.headers.get("retry-after"));
            if (hasNoRequestsLeft(response) || !retrySeconds || retrySeconds > MAX_RETRY_SECONDS || attempt === MAX_ATTEMPTS) {
                throw new RatingsLimitReachedError("The limit of MDBList is reached");
            }
            await sleep(retrySeconds * 1000, undefined, { signal });
        }
    }

    private request(path: string, key: string, { signal, ...options }: RequestInit = {}): Promise<Response> {
        const url = new URL(`${this.config.mdblist.apiUrl}${path}`);
        // MDBList does not accept keys in a header
        url.searchParams.set("apikey", key);
        const timeout = AbortSignal.timeout(TIMEOUT_MS);
        // Without redirects, so that the key is not sent to another server
        return fetch(url, { ...options, redirect: "error", signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    }

    private async getKey(): Promise<string | null | undefined> {
        return (await this.settingsService.get()).mdblistApiKey;
    }
}

function isKeyRejected({ status }: Response): boolean {
    return status === 401 || status === 403;
}

function hasNoRequestsLeft({ headers }: Response): boolean {
    return headers.get("x-ratelimit-remaining")?.trim() === "0";
}

function mapTitles(titles: unknown): Map<string, LoadedRating[]> {
    if (!Array.isArray(titles)) {
        throw new Error("MDBList responded with an unknown format");
    }
    return new Map(
        (titles as MdblistTitle[]).flatMap(({ ids, ratings }) => {
            const mapped = (ratings ?? []).flatMap((rating) => mapRating(rating) ?? []);
            // `popcorn` and `tomatoesaudience` are the same source
            return ids?.imdb ? [[ids.imdb, [...new Map(mapped.map((rating) => [rating.source, rating])).values()]] as const] : [];
        }),
    );
}

function mapRating(rating: MdblistRating): LoadedRating | null {
    const target = sources[rating.source];
    const value = target?.source === RatingSource.letterboxd ? getLetterboxdValue(rating) : rating.value;
    // -1 means that there is no rating yet
    if (!target || value == null || value < 0 || value > target.scale || (value === 0 && !rating.votes)) {
        return null;
    }
    return { ...target, value, voteCount: rating.votes ?? null };
}

/** If several titles are requested at once, MDBList can return the value on a scale of 10 instead of 5. */
function getLetterboxdValue({ value, score }: MdblistRating): number | null | undefined {
    if (value == null) {
        return value;
    }
    const isOnScaleOf10 = score ? Math.abs(value * 10 - score) < Math.abs(value * 20 - score) : value > 5;
    return isOnScaleOf10 ? value / 2 : value;
}
