import type { Config } from "@src/config/config";
import type { SettingsService } from "@src/settings/settings.service";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TitleType } from "../entities/library.enums";
import { MdblistProvider } from "./mdblist.provider";
import { RatingsKeyRejectedError, RatingsLimitReachedError } from "./ratings-provider";

const KEY = "secret-key";

interface FakeResponse {
    status?: number;
    headers?: Record<string, string>;
    body?: unknown;
}

function createProvider(mdblistApiKey: string | null, apiUrl: string): MdblistProvider {
    return new MdblistProvider({ mdblist: { apiUrl } } as Config, { get: async () => ({ mdblistApiKey }) } as unknown as SettingsService);
}

describe("MdblistProvider", () => {
    let server: Server;
    let apiUrl: string;
    let provider: MdblistProvider;
    let requests: { method?: string; path: string; body: string }[];
    let respond: () => FakeResponse;
    const signal = new AbortController().signal;

    beforeEach(async () => {
        requests = [];
        server = createServer(async (request, response) => {
            const url = new URL(request.url ?? "", "http://localhost");
            requests.push({ method: request.method, path: url.pathname, body: (await request.toArray()).join("") });
            const { status = 200, headers, body = {} } = url.searchParams.get("apikey") === KEY ? respond() : { status: 403 };
            response.writeHead(status, headers).end(JSON.stringify(body));
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        provider = createProvider(KEY, apiUrl);
    });

    afterEach(() => {
        server.close();
    });

    const getMovieRatings = async (ratings: object[]) => {
        respond = () => ({ body: [{ ids: { imdb: "tt1" }, ratings }] });
        return (await provider.getRatings(TitleType.movie, ["tt1"], signal)).ratings.get("tt1");
    };

    it("loads the ratings of several titles with one request", async () => {
        respond = () => ({
            headers: { "x-ratelimit-remaining": "999" },
            body: [
                {
                    ids: { imdb: "tt0133093" },
                    ratings: [
                        { source: "imdb", value: 8.7, score: 87, votes: 2_200_000 },
                        { source: "tomatoes", value: 83, score: 83, votes: 207 },
                        { source: "popcorn", value: 85, score: 85, votes: null },
                        { source: "tmdb", value: 82, score: 82, votes: 27_000 },
                        { source: "unknown", value: 1, score: 1, votes: 1 },
                    ],
                },
            ],
        });

        const { ratings, isLimitReached } = await provider.getRatings(TitleType.movie, ["tt0133093", "tt9999999"], signal);

        expect(requests).toEqual([{ method: "POST", path: "/imdb/movie", body: '{"ids":["tt0133093","tt9999999"]}' }]);
        expect(isLimitReached).toBe(false);
        expect(ratings).toEqual(
            new Map([
                [
                    "tt0133093",
                    [
                        { source: "imdb", value: 8.7, scale: 10, voteCount: 2_200_000 },
                        { source: "rottenTomatoes", value: 83, scale: 100, voteCount: 207 },
                        { source: "rottenTomatoesAudience", value: 85, scale: 100, voteCount: null },
                    ],
                ],
            ]),
        );
    });

    it("requests series separately", async () => {
        respond = () => ({ body: [] });
        await expect(provider.getRatings(TitleType.series, ["tt1"], signal)).resolves.toMatchObject({ ratings: new Map() });
        expect(requests[0].path).toBe("/imdb/show");
    });

    it("leaves out ratings without a value", async () => {
        await expect(
            getMovieRatings([
                { source: "imdb", value: null, votes: null },
                { source: "metacritic", value: -1, votes: null },
                { source: "trakt", value: 0, votes: 0 },
                { source: "myanimelist", value: 88, votes: 3 },
            ]),
        ).resolves.toEqual([]);
    });

    it("keeps 0 % if there are votes", async () => {
        await expect(getMovieRatings([{ source: "tomatoes", value: 0, score: 0, votes: 40 }])).resolves.toMatchObject([{ value: 0 }]);
    });

    it.each([
        { value: 4.1, score: 82 },
        { value: 8.2, score: 82 },
        { value: 8.2, score: null },
    ])("reads Letterboxd on both scales: $value with the score $score", async (rating) => {
        await expect(getMovieRatings([{ source: "letterboxd", votes: 10, ...rating }])).resolves.toMatchObject([{ value: 4.1, scale: 5 }]);
    });

    it("reports that no requests are left", async () => {
        respond = () => ({ headers: { "x-ratelimit-remaining": "0" }, body: [] });
        await expect(provider.getRatings(TitleType.movie, ["tt1"], signal)).resolves.toMatchObject({ isLimitReached: true });
    });

    it("does not wait for the end of the daily limit", async () => {
        respond = () => ({ status: 429, headers: { "retry-after": "40000", "x-ratelimit-remaining": "0" } });
        await expect(provider.getRatings(TitleType.movie, ["tt1"], signal)).rejects.toThrow(RatingsLimitReachedError);
        expect(requests).toHaveLength(1);
    });

    it("waits for the end of the short limit", async () => {
        respond = () => (requests.length === 1 ? { status: 429, headers: { "retry-after": "1", "x-ratelimit-remaining": "500" } } : { body: [] });
        await expect(provider.getRatings(TitleType.movie, ["tt1"], signal)).resolves.toMatchObject({ ratings: new Map() });
        expect(requests).toHaveLength(2);
    });

    it("recognizes a key that was rejected", async () => {
        const otherProvider = createProvider("wrong", apiUrl);
        await expect(otherProvider.getRatings(TitleType.movie, ["tt1"], signal)).rejects.toThrow(RatingsKeyRejectedError);
    });

    it("checks a key", async () => {
        respond = () => ({});
        await expect(provider.isKeyValid(KEY)).resolves.toBe(true);
        await expect(provider.isKeyValid("wrong")).resolves.toBe(false);
        expect(requests[0].path).toBe("/user");

        respond = () => ({ status: 500 });
        await expect(provider.isKeyValid(KEY)).rejects.toThrow("500");
    });

    it("is only configured with a key", async () => {
        await expect(provider.isConfigured()).resolves.toBe(true);
        await expect(createProvider(null, apiUrl).isConfigured()).resolves.toBe(false);
    });

    it("never has the key in its errors", async () => {
        const getError = (source: MdblistProvider) => source.getRatings(TitleType.movie, ["tt1"], signal).catch((error) => error);
        respond = () => ({ status: 500 });
        const errors = [await getError(provider)];
        respond = () => ({ status: 302, headers: { location: "https://example.com" } });
        errors.push(await getError(provider), await getError(createProvider(KEY, "http://127.0.0.1:1")));

        for (const error of errors) {
            expect(error).toBeInstanceOf(Error);
            expect(`${error.stack} ${String(error.cause)}`).not.toContain(KEY);
        }
    });
});
