import type { Config } from "@src/config/config";
import type { SettingsService } from "@src/settings/settings.service";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Language } from "../entities/library.enums";
import { TmdbProvider } from "./tmdb.provider";

interface FakeResponse {
    status?: number;
    headers?: Record<string, string>;
    body?: object;
}

function createProvider(tmdbAccessToken: string | null, apiUrl: string): TmdbProvider {
    return new TmdbProvider(
        { tmdb: { apiUrl, imageUrl: "https://images.example.com" } } as Config,
        { get: async () => ({ tmdbAccessToken }) } as unknown as SettingsService,
    );
}

describe("TmdbProvider", () => {
    let server: Server;
    let provider: TmdbProvider;
    let requests: URL[];
    let respond: (url: URL) => FakeResponse;

    beforeEach(async () => {
        requests = [];
        server = createServer((request, response) => {
            const url = new URL(request.url ?? "", "http://localhost");
            requests.push(url);
            const { status = 200, headers, body = {} } = request.headers.authorization === "Bearer token" ? respond(url) : { status: 401 };
            response.writeHead(status, headers).end(JSON.stringify(body));
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/3`;
        provider = createProvider("token", apiUrl);
    });

    afterEach(() => {
        server.close();
    });

    const isGerman = (url: URL) => url.searchParams.get("language") === "de-DE";

    it("searches movies", async () => {
        respond = () => ({
            body: {
                results: [
                    { id: 603, title: "Matrix", original_title: "The Matrix", release_date: "1999-03-31", overview: "", poster_path: "/matrix.jpg" },
                ],
            },
        });

        const candidates = await provider.searchMovies({ name: "Matrix & Co", year: 1999, language: Language.de });

        expect(candidates).toEqual([
            { id: "603", name: "Matrix", originalName: "The Matrix", year: 1999, overview: null, posterPath: "/matrix.jpg" },
        ]);
        expect(requests[0].pathname).toBe("/3/search/movie");
        expect(Object.fromEntries(requests[0].searchParams)).toEqual({
            query: "Matrix & Co",
            year: "1999",
            language: "de-DE",
            include_adult: "false",
        });
    });

    it("loads a series in all languages", async () => {
        respond = (url) => ({
            body: {
                id: 1,
                name: isGerman(url) ? "葬送のフリーレン" : "Frieren",
                original_name: "葬送のフリーレン",
                original_language: "ja",
                first_air_date: "2023-09-29",
                episode_run_time: [24],
                overview: isGerman(url) ? "" : "An elf",
                poster_path: "/poster.jpg",
                backdrop_path: null,
                genres: [{ id: 16 }, { id: 10765 }, { id: 10759 }, { id: 1 }],
                vote_average: 8.8,
                vote_count: 412,
                images: { logos: [{ file_path: "/logo.png", iso_639_1: "en", width: 500, height: 200 }] },
                seasons: [
                    { season_number: 0, episode_count: 3 },
                    { season_number: 1, episode_count: 28 },
                ],
                external_ids: { imdb_id: "tt22248376" },
            },
        });

        await expect(provider.getSeries("1")).resolves.toEqual({
            originalName: "葬送のフリーレン",
            year: 2023,
            genres: ["animation", "scienceFiction", "fantasy", "action", "adventure"],
            runtimeMinutes: 24,
            posterPath: "/poster.jpg",
            backdropPath: null,
            seasonEpisodeCounts: [
                { season: 0, episodes: 3 },
                { season: 1, episodes: 28 },
            ],
            imdbId: "tt22248376",
            rating: { source: "tmdb", value: 8.8, scale: 10, voteCount: 412 },
            translations: {
                de: { name: null, overview: null },
                en: { name: "Frieren", overview: "An elf" },
            },
            // Without a German name, the site shows the English one
            logos: { de: { path: "/logo.png", aspectRatio: 2.5 }, en: { path: "/logo.png", aspectRatio: 2.5 } },
            thumbnails: { de: null, en: null },
        });
    });

    it("loads a movie without an IMDb ID and votes", async () => {
        respond = () => ({
            body: {
                title: "Home video",
                original_title: "Home video",
                original_language: "en",
                genres: [],
                vote_average: 0,
                vote_count: 0,
                external_ids: { imdb_id: "" },
            },
        });

        await expect(provider.getMovie("1")).resolves.toMatchObject({ imdbId: null, rating: null });
        expect(requests[0].searchParams.get("append_to_response")).toBe("external_ids,images");
    });

    it.each([
        ["uses the one of each language", "Matrix", ["de", "en"], { de: "/de.png", en: "/en.png" }],
        ["uses another language if the name is the same", "Matrix", ["en"], { de: "/en.png", en: "/en.png" }],
        ["uses no logo with another name", "Die Matrix", ["en"], { de: null, en: "/en.png" }],
        ["uses another language if the name is only spelled differently", "MATRIX!", ["en"], { de: "/en.png", en: "/en.png" }],
        ["uses vector images as PNG", "Die Matrix", ["svg"], { de: "/vector.png", en: null }],
        ["uses no logos without a language", "Matrix", ["none"], { de: null, en: null }],
    ])("%s as logo", async (_description, germanName, logoLanguages, expected) => {
        const createLogo = (file_path: string, iso_639_1: string | null) => ({ file_path, iso_639_1, width: 500, height: 200 });
        respond = (url) => ({
            body: {
                title: isGerman(url) ? germanName : "Matrix",
                original_title: "Matrix",
                original_language: "en",
                vote_average: 0,
                vote_count: 0,
                genres: [],
                images: {
                    logos: [
                        createLogo("/none.png", null),
                        ...logoLanguages.map((language) => {
                            if (language === "svg") {
                                return createLogo("/vector.svg", "de");
                            }
                            return createLogo(`/${language}.png`, language === "none" ? "fr" : language);
                        }),
                    ],
                },
            },
        });

        const metadata = await provider.getMovie("603");

        expect({ de: metadata?.logos.de?.path ?? null, en: metadata?.logos.en?.path ?? null }).toEqual(expected);
        expect(metadata?.rating).toBeNull();
        expect(requests[0].searchParams.get("append_to_response")).toBe("external_ids,images");
        expect(requests[0].searchParams.get("include_image_language")).toBe("de,en");
    });

    it.each([
        ["uses the best rated one of each language", "Matrix", ["en", "de"], { de: "/de-1.jpg", en: "/en-0.jpg" }],
        ["uses another language if the name is the same", "Matrix", ["en", "en"], { de: "/en-0.jpg", en: "/en-0.jpg" }],
        ["uses no image with another name", "Die Matrix", ["en"], { de: null, en: "/en-0.jpg" }],
        ["uses no images without text", "Matrix", [null, "xx"], { de: null, en: null }],
    ])("%s as thumbnail", async (_description, germanName, imageLanguages, expected) => {
        respond = (url) => ({
            body: {
                title: isGerman(url) ? germanName : "Matrix",
                original_title: "Matrix",
                original_language: "en",
                genres: [],
                images: {
                    backdrops: imageLanguages.map((language, index) => ({
                        file_path: `/${language}-${index}.jpg`,
                        iso_639_1: language,
                        width: 1920,
                        height: 1080,
                    })),
                },
            },
        });

        expect((await provider.getMovie("603"))?.thumbnails).toEqual(expected);
    });

    it("only returns images in a used language", async () => {
        const image = (file_path: string, iso_639_1: string | null) => ({ file_path, iso_639_1, width: 2000, height: 3000 });
        respond = (url) =>
            url.pathname.endsWith("/images")
                ? {
                      body: {
                          posters: [image("/ja.jpg", "ja"), image("/fr.jpg", "fr"), image("/de.jpg", "de")],
                          backdrops: [image("/none.jpg", null), image("/xx.jpg", "xx")],
                          logos: [image("/vector.svg", "en"), image("/en.png", "en"), image("/fr.png", "fr")],
                      },
                  }
                : { body: { original_language: "ja" } };

        await expect(provider.getSeriesImages("1")).resolves.toEqual({
            posters: [
                { path: "/ja.jpg", language: "ja", width: 2000, height: 3000 },
                { path: "/de.jpg", language: "de", width: 2000, height: 3000 },
            ],
            backdrops: [
                { path: "/none.jpg", language: null, width: 2000, height: 3000 },
                { path: "/xx.jpg", language: null, width: 2000, height: 3000 },
            ],
            logos: [
                { path: "/vector.png", language: "en", width: 2000, height: 3000 },
                { path: "/en.png", language: "en", width: 2000, height: 3000 },
            ],
        });
        expect(requests.map(({ pathname }) => pathname).sort()).toEqual(["/3/tv/1", "/3/tv/1/images"]);
    });

    it("returns the posters of a season in a used language", async () => {
        const image = (file_path: string, iso_639_1: string) => ({ file_path, iso_639_1, width: 2000, height: 3000 });
        respond = (url) =>
            url.pathname.endsWith("/season/2/images")
                ? { body: { posters: [image("/fr.jpg", "fr"), image("/de.jpg", "de")] } }
                : { body: { original_language: "ja" } };

        await expect(provider.getSeasonPosters("1", 2)).resolves.toEqual([{ path: "/de.jpg", language: "de", width: 2000, height: 3000 }]);
    });

    it("returns the images of an episode", async () => {
        respond = () => ({ body: { stills: [{ file_path: "/a.jpg", iso_639_1: null, width: 1920, height: 1080 }] } });

        await expect(provider.getEpisodeStills("1", 2, 3)).resolves.toEqual([{ path: "/a.jpg", language: null, width: 1920, height: 1080 }]);
        expect(requests.map(({ pathname }) => pathname)).toEqual(["/3/tv/1/season/2/episode/3/images"]);
    });

    it("ignores placeholder names of episodes", async () => {
        respond = (url) => ({
            body: { poster_path: null, episodes: [{ episode_number: 5, name: isGerman(url) ? "Folge 5" : "Phantoms of the Dead", air_date: "" }] },
        });

        const season = await provider.getSeason("1", 1);

        expect(season?.episodes[0]).toMatchObject({ number: 5, airDate: null });
        expect(season?.episodes[0].translations).toEqual({
            de: { name: null, overview: null },
            en: { name: "Phantoms of the Dead", overview: null },
        });
    });

    it("returns null for unknown IDs and throws for other errors", async () => {
        respond = () => ({ status: 404 });
        await expect(provider.getMovie("1")).resolves.toBeNull();

        respond = () => ({ status: 500 });
        await expect(provider.getMovie("1")).rejects.toThrow("500");
    });

    it("repeats the request when TMDB limits the rate", async () => {
        respond = () => (requests.length === 1 ? { status: 429, headers: { "retry-after": "1" } } : { body: { results: [] } });

        await expect(provider.searchSeries({ name: "Dark", language: Language.en })).resolves.toEqual([]);
        expect(requests).toHaveLength(2);
    });

    it("is not configured without a token", async () => {
        await expect(provider.isConfigured()).resolves.toBe(true);
        await expect(createProvider(null, "http://127.0.0.1:1").isConfigured()).resolves.toBe(false);
    });

    it("checks a new token", async () => {
        respond = () => ({ body: { success: true } });
        await expect(provider.isTokenValid("token")).resolves.toBe(true);
        await expect(provider.isTokenValid("other")).resolves.toBe(false);
        expect(requests[0].pathname).toBe("/3/authentication");

        respond = () => ({ status: 503 });
        await expect(provider.isTokenValid("token")).rejects.toThrow("503");
    });

    it("uses the original image only if the smaller one is not wide enough", () => {
        expect(provider.getImageUrl("/a.jpg", "backdrop", 1200)).toBe("https://images.example.com/w1280/a.jpg");
        expect(provider.getImageUrl("/a.jpg", "backdrop", 1920)).toBe("https://images.example.com/original/a.jpg");
        expect(provider.getImageUrl("/a.jpg", "poster", 1080)).toBe("https://images.example.com/original/a.jpg");
    });

    it("returns other orders of the episodes", async () => {
        const episodes = (season: number, ...numbers: number[]) =>
            numbers.map((episode_number, index) => ({ season_number: season, episode_number, order: index }));
        respond = ({ pathname }) => {
            if (pathname === "/3/tv/1/episode_groups") {
                return { body: { results: [{ id: "a" }, { id: "b" }, { id: "gone" }] } };
            }
            if (pathname === "/3/tv/episode_group/a") {
                return { body: { name: "Absolute", groups: [{ order: 0, episodes: episodes(1, 2, 1).reverse() }] } };
            }
            return pathname === "/3/tv/episode_group/b"
                ? {
                      body: {
                          name: "DVD",
                          groups: [
                              { order: 2, episodes: episodes(2, 1) },
                              { order: 0, episodes: episodes(0, 1) },
                              { order: 1, episodes: episodes(1, 1) },
                          ],
                      },
                  }
                : { status: 404 };
        };

        await expect(provider.getEpisodeOrders("1")).resolves.toEqual([
            {
                name: "Absolute",
                seasons: [
                    {
                        number: 0,
                        episodes: [
                            { season: 1, episode: 2 },
                            { season: 1, episode: 1 },
                        ],
                    },
                ],
            },
            {
                name: "DVD",
                seasons: [
                    { number: 1, episodes: [{ season: 1, episode: 1 }] },
                    { number: 2, episodes: [{ season: 2, episode: 1 }] },
                ],
            },
        ]);
    });
});
