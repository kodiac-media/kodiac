import type { EntityManager } from "@mikro-orm/postgresql";
import type { SettingsService } from "@src/settings/settings.service";
import { TaskLog } from "@src/tasks/task-log";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gzipSync } from "zlib";

import type { AnimeName } from "../entities/anime-name.entity";
import { TitleType } from "../entities/library.enums";
import type { MetadataProvider, ReleaseYears } from "../metadata/metadata-provider";
import { AnimeListService } from "./anime-list.service";

const HOUR_MS = 60 * 60 * 1000;

type Name = Pick<AnimeName, "key" | "type" | "isOfficial" | "anidbId" | "metadataId" | "season" | "episodeOffset">;

interface Settings {
    isAnimeListUsed: boolean;
    animeListRequestedAt?: Date | null;
    animeListLoadedAt?: Date | null;
}

const createName = (values: Partial<Name>): Name => ({
    key: "hunterxhunter",
    type: TitleType.series,
    isOfficial: true,
    anidbId: 1,
    metadataId: "1",
    season: 1,
    episodeOffset: 0,
    ...values,
});

const names = `<animetitles><anime aid="9541"><title type="main" xml:lang="x-jat">Shingeki no Kyojin</title></anime></animetitles>`;
const mappings = `<anime-list><anime anidbid="9541" tmdbtv="1429" tmdbseason="1" tmdboffset="" tmdbid=""/></anime-list>`;

describe("AnimeListService", () => {
    let stored: Name[];
    let settings: Settings;
    let years: Record<string, ReleaseYears>;
    let log: TaskLog;
    let service: AnimeListService;
    const signal = new AbortController().signal;
    const request = vi.fn<(host: string) => Response>();
    const getReleaseYears = vi.fn<MetadataProvider["getReleaseYears"]>();

    const getLog = () => log.entries.map(({ code }) => code);
    const getAniDbRequests = () => request.mock.calls.filter(([host]) => host === "anidb.net").length;
    const write: TaskLog["write"] = (...entry) => log.write(...entry);
    const update = () => service.update({ log: log.write, skip: log.skip, signal });

    beforeEach(() => {
        stored = [];
        settings = { isAnimeListUsed: true };
        years = {};
        log = new TaskLog();
        request.mockReset().mockImplementation((host) => new Response(host === "anidb.net" ? gzipSync(names) : mappings));
        getReleaseYears.mockReset().mockImplementation(async (_type, id) => years[id] ?? null);
        vi.stubGlobal("fetch", async (url: string) => request(new URL(url).host));

        const database = {
            fork: () => database,
            transactional: (callback: (em: unknown) => Promise<void>) => callback(database),
            count: async () => stored.length,
            find: async (_entity: unknown, where: Partial<Name>) =>
                stored.filter((name) => Object.entries(where).every(([field, value]) => name[field as keyof Name] === value)),
            nativeDelete: async () => (stored = []),
            insertMany: async (_entity: unknown, data: Name[]) => stored.push(...data),
            upsert: async (_entity: unknown, values: object) => Object.assign(settings, values),
        };
        service = new AnimeListService(
            database as unknown as EntityManager,
            { get: async () => settings, update: async (changes: object) => Object.assign(settings, changes) } as unknown as SettingsService,
            { getReleaseYears } as unknown as MetadataProvider,
        );
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    describe("update", () => {
        it("loads the list only once a day", async () => {
            await update();
            await update();

            expect(stored).toMatchObject([{ key: "shingekinokyojin", metadataId: "1429" }]);
            expect(settings.animeListLoadedAt).toBeInstanceOf(Date);
            expect(getAniDbRequests()).toBe(1);
            expect(getLog()).toEqual(["animeListUpdated", "animeListLoadedRecently"]);
            expect(log.skipReason).toMatchObject({ level: "info", values: { loadedAt: settings.animeListLoadedAt?.toISOString() } });
        });

        it("also waits a day after AniDB has refused the request", async () => {
            vi.useFakeTimers({ toFake: ["Date"] });
            request.mockImplementation((host) => (host === "anidb.net" ? new Response("banned", { status: 403 }) : new Response(mappings)));

            await service.ensureLoaded({ log: write, signal });
            vi.setSystemTime(Date.now() + HOUR_MS);
            await service.ensureLoaded({ log: write, signal });

            expect(getAniDbRequests()).toBe(1);
            expect(settings.animeListLoadedAt).toBeUndefined();

            vi.setSystemTime(Date.now() + 23 * HOUR_MS);
            await service.ensureLoaded({ log: write, signal });

            expect(getAniDbRequests()).toBe(2);
            // The scan goes on without the list
            expect(log.skipReason).toBeNull();
        });

        it("also waits a day after a list that cannot be read, and keeps the previous names", async () => {
            stored = [createName({})];
            request.mockImplementation((host) => new Response(host === "anidb.net" ? "<html>" : mappings));

            await expect(update()).rejects.toThrow();
            await update();

            expect(getAniDbRequests()).toBe(1);
            expect(stored).toHaveLength(1);
            expect(log.skipReason).toMatchObject({ code: "animeListLastLoadFailed", level: "warning" });
        });

        it("does not ask AniDB if the other list cannot be loaded, and tries it again", async () => {
            request.mockImplementation(() => new Response(null, { status: 500 }));
            await expect(update()).rejects.toThrow();
            expect(getAniDbRequests()).toBe(0);

            request.mockImplementation((host) => new Response(host === "anidb.net" ? gzipSync(names) : mappings));
            await update();
            expect(stored).toHaveLength(1);
        });

        it("loads the list only once if a task and a scan need it at the same time", async () => {
            await Promise.all([update(), service.ensureLoaded({ log: write, signal })]);

            expect(getAniDbRequests()).toBe(1);
        });

        it("does not ask anyone if the list is turned off", async () => {
            settings.isAnimeListUsed = false;
            await update();
            expect(log.skipReason).toMatchObject({ code: "animeListIsOff" });
            await service.ensureLoaded({ log: write, signal });

            expect(request).not.toHaveBeenCalled();
        });
    });

    describe("recognizeAll", () => {
        const recognize = async (
            ...detected: { title: string; year?: number; season?: number; alternativeTitle?: string; alternativeYear?: number }[]
        ) => {
            const { results, isComplete } = await service.recognizeAll(
                detected.map((values) => ({ type: "series" as const, ...values })),
                signal,
            );
            return { results: [...results.values()], isComplete };
        };

        beforeEach(() => {
            stored = [
                createName({ anidbId: 132, metadataId: "45952" }),
                createName({ anidbId: 8550, metadataId: "46298", season: null }),
                createName({ key: "catseye", anidbId: 1025, metadataId: "34114", season: 1 }),
                createName({ key: "catseye", anidbId: 14582, metadataId: "34114", season: 2 }),
                createName({ key: "shingekinokyojinseason3", anidbId: 13241, metadataId: "1429", season: 3 }),
            ];
            years = {
                45952: { year: 1999, seasons: [{ season: 1, year: 1999 }] },
                46298: { year: 2011, seasons: [{ season: 1, year: 2011 }] },
                34114: {
                    year: 1983,
                    seasons: [
                        { season: 1, year: 1983 },
                        { season: 2, year: 1984 },
                    ],
                },
                1429: {
                    year: 2013,
                    seasons: [
                        { season: 1, year: 2013 },
                        { season: 3, year: 2018 },
                    ],
                },
            };
        });

        it("keeps series with the same name and different years apart", async () => {
            const { results } = await recognize({ title: "Hunter x Hunter", year: 2011 }, { title: "Hunter x Hunter", year: 1999 });

            expect(results).toMatchObject([
                { year: 2011, metadataId: "46298" },
                { year: 1999, metadataId: "45952" },
            ]);
        });

        it("does not decide between series with the same name without a year", async () => {
            const { results, isComplete } = await recognize({ title: "Hunter x Hunter" });

            expect(results).toEqual([{ key: "hunterxhunter", title: "Hunter x Hunter", year: undefined, metadataId: undefined }]);
            expect(isComplete).toBe(true);
        });

        it("ignores an anime from another year", async () => {
            const { results, isComplete } = await recognize(
                { title: "Cat's Eye", year: 2025 },
                { title: "Cat's Eye", year: 1984 },
                { title: "Cat's Eye" },
            );

            expect(results).toMatchObject([
                { year: 1984, metadataId: "34114" },
                { year: undefined, metadataId: "34114" },
            ]);
            expect(isComplete).toBe(true);
        });

        it("accepts the year of the series and the one of the season", async () => {
            const title = "Shingeki no Kyojin Season 3";
            const { results } = await recognize({ title, year: 2013 }, { title, year: 2018 }, { title, year: 2023 });

            expect(results.map(({ year }) => year)).toEqual([2013, 2018]);
        });

        describe("with the year of a later season", () => {
            const title = "My Hero Academia";

            beforeEach(() => {
                stored = [
                    createName({ key: "myheroacademia", metadataId: "65930", season: 1 }),
                    createName({ key: "bokunoheroacademia", metadataId: "65930", season: 1 }),
                    createName({ key: "bokunoheroacademia", anidbId: 2, metadataId: "65930", season: 2 }),
                    createName({ key: "myheroacademiaseason2", anidbId: 2, metadataId: "65930", season: 2 }),
                ];
                years = {
                    65930: {
                        year: 2016,
                        seasons: [
                            { season: 1, year: 2016 },
                            { season: 2, year: 2017 },
                        ],
                    },
                };
            });

            it("uses this season", async () => {
                const { results } = await recognize({ title, year: 2017 }, { title: "Boku no Hero Academia", year: 2017 });

                expect(results.map(({ key }) => key)).toEqual(["myheroacademiaseason2", "myheroacademiaseason2"]);
            });

            it("accepts a difference of one year only if no season fits exactly", async () => {
                const { results } = await recognize({ title, year: 2016 }, { title, year: 2015 }, { title });

                expect(results.map(({ key }) => key)).toEqual(["myheroacademia", "myheroacademia", "myheroacademia"]);
            });

            it("keeps the season in the file name", async () => {
                expect((await recognize({ title, year: 2017, season: 1 })).results).toMatchObject([{ key: "myheroacademia" }]);
            });
        });

        it("compares the year of the folder if the files have none", async () => {
            const { results } = await recognize({ title: "Anime", year: 2025, alternativeTitle: "Cats Eye" });

            expect(results).toEqual([]);
        });

        it("is not complete if the year cannot be checked", async () => {
            getReleaseYears.mockRejectedValue(new Error("TMDB responded with 500"));
            const { results, isComplete } = await recognize({ title: "Cat's Eye", year: 2025 }, { title: "Cat's Eye" });

            expect(results).toMatchObject([{ year: 2025, metadataId: undefined }, { metadataId: "34114" }]);
            expect(isComplete).toBe(false);
        });

        it("recognizes nothing if the list is turned off", async () => {
            settings.isAnimeListUsed = false;

            expect((await recognize({ title: "Cat's Eye" })).results).toEqual([]);
        });
    });
});
