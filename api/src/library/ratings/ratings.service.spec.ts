import type { EntityManager } from "@mikro-orm/postgresql";
import type { SettingsService } from "@src/settings/settings.service";
import { TaskLog } from "@src/tasks/task-log";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RatingSource, TitleType } from "../entities/library.enums";
import { Title } from "../entities/title.entity";
import { RatingsService } from "./ratings.service";
import { type LoadedRating, RatingsKeyRejectedError, RatingsLimitReachedError, type RatingsProvider } from "./ratings-provider";

const DAY_MS = 24 * 60 * 60 * 1000;
const now = Date.now();
const daysAgo = (days: number) => new Date(now - days * DAY_MS);
const imdb: LoadedRating = { source: RatingSource.imdb, value: 8.7, scale: 10, voteCount: 5 };

interface FakeTitle {
    id: string;
    type: TitleType;
    imdbId: string | null;
    detectedName: string;
    ratingsLoadedAt: Date | null;
}

/** Only knows the queries that the service sends. */
class FakeDatabase {
    titles: FakeTitle[] = [];
    ratings: (LoadedRating & { title: string; loadedAt: Date })[] = [];

    fork = () => this;
    transactional = (callback: (em: FakeDatabase) => Promise<void>) => callback(this);
    create = (_entity: unknown, values: object) => values;
    count = async () => this.titles.filter(({ imdbId }) => !imdbId).length;

    find = async (_entity: unknown, where: { type?: TitleType; imdbId: { $in?: string[] }; $or?: [object, { ratingsLoadedAt: { $lt: Date } }] }) => {
        const { $in } = where.imdbId;
        if ($in) {
            return this.titles.filter(({ type, imdbId }) => type === where.type && imdbId && $in.includes(imdbId));
        }
        const before = where.$or?.[1].ratingsLoadedAt.$lt ?? new Date(0);
        return this.titles
            .filter(({ imdbId, ratingsLoadedAt }) => imdbId && (!ratingsLoadedAt || ratingsLoadedAt < before))
            .sort((a, b) => (a.ratingsLoadedAt?.getTime() ?? 0) - (b.ratingsLoadedAt?.getTime() ?? 0));
    };

    nativeDelete = async (_entity: unknown, where: { title?: { $in: string[] }; loadedAt?: { $lt: Date } }) => {
        this.ratings = this.ratings.filter(
            ({ source, title, loadedAt }) =>
                source === RatingSource.tmdb ||
                (where.title && !where.title.$in.includes(title)) ||
                (where.loadedAt && loadedAt >= where.loadedAt.$lt),
        );
    };

    persistAndFlush = async (ratings: FakeDatabase["ratings"]) => {
        this.ratings.push(...ratings);
    };

    nativeUpdate = async (entity: unknown, { id }: { id?: { $in: string[] } }, values: Partial<FakeTitle>) => {
        expect(entity).toBe(Title);
        this.titles.filter((title) => !id || id.$in.includes(title.id)).forEach((title) => Object.assign(title, values));
    };
}

describe("RatingsService", () => {
    let database: FakeDatabase;
    let settings: { mainRatingSource: RatingSource };
    let log: TaskLog;
    let controller: AbortController;
    let service: RatingsService;
    const getRatings = vi.fn<RatingsProvider["getRatings"]>();
    const isConfigured = vi.fn<RatingsProvider["isConfigured"]>();

    beforeEach(() => {
        database = new FakeDatabase();
        settings = { mainRatingSource: RatingSource.imdb };
        log = new TaskLog();
        controller = new AbortController();
        isConfigured.mockReset().mockResolvedValue(true);
        getRatings
            .mockReset()
            .mockImplementation(async (_type, imdbIds) => ({ ratings: new Map(imdbIds.map((id) => [id, [imdb]])), isLimitReached: false }));
        service = new RatingsService(
            database as unknown as EntityManager,
            { name: "Example", url: "https://example.com", maxTitlesPerRequest: 2, getRatings, isConfigured } as unknown as RatingsProvider,
            { get: async () => settings } as unknown as SettingsService,
        );
    });

    const addTitle = (id: string, values: Partial<FakeTitle> = {}) =>
        database.titles.push({ id, type: TitleType.movie, imdbId: `tt${id}`, detectedName: `Title ${id}`, ratingsLoadedAt: null, ...values });
    const update = () => service.update({ log: log.write, skip: log.skip, signal: controller.signal });
    const getCodes = () => log.entries.map(({ code }) => code);
    const getRequestedIds = () => getRatings.mock.calls.map(([, imdbIds]) => imdbIds);

    describe("update", () => {
        it("saves the ratings", async () => {
            addTitle("1");
            await update();
            expect(database.ratings).toEqual([{ ...imdb, title: "1", loadedAt: expect.any(Date) }]);
            expect(database.titles[0].ratingsLoadedAt).toBeInstanceOf(Date);
            expect(log.entries).toMatchObject([{ code: "ratingsUpdated", values: { updated: 1, notFound: 0, withoutImdbId: 0 } }]);
        });

        it("does not request a title again that the provider does not know", async () => {
            addTitle("1");
            getRatings.mockResolvedValue({ ratings: new Map(), isLimitReached: false });
            await update();
            await update();
            expect(getRatings).toHaveBeenCalledTimes(1);
            expect(log.entries[0]).toMatchObject({ code: "ratingsNotFound", level: "info", values: { title: "Title 1" } });
        });

        it("skips titles without an IMDb ID", async () => {
            addTitle("1", { imdbId: null });
            await update();
            expect(getRatings).not.toHaveBeenCalled();
            expect(log.entries).toMatchObject([{ code: "ratingsUpdated", values: { updated: 0, notFound: 0, withoutImdbId: 1 } }]);
        });

        it("requests new titles first, then old ones", async () => {
            addTitle("1", { ratingsLoadedAt: daysAgo(5) });
            addTitle("2", { ratingsLoadedAt: daysAgo(6) });
            addTitle("3", { ratingsLoadedAt: daysAgo(8) });
            addTitle("4");
            await update();
            expect(getRequestedIds()).toEqual([["tt4"], ["tt3", "tt2"]]);
        });

        it("stops at the limit and continues there", async () => {
            ["1", "2", "3", "4", "5"].forEach((id) => addTitle(id));
            getRatings.mockImplementationOnce(async () => ({ ratings: new Map(), isLimitReached: true }));
            await update();
            expect(getRequestedIds()).toEqual([["tt1", "tt2"]]);
            expect(log.entries.at(-1)).toMatchObject({ code: "ratingsLimitReached", values: { waiting: 3 } });
            expect(log.problemCount).toBe(0);
            expect(log.skipReason).toBeNull();

            getRatings.mockClear();
            await update();
            expect(getRequestedIds()).toEqual([["tt3", "tt4"], ["tt5"]]);
        });

        it("is skipped if the limit was already reached before", async () => {
            addTitle("1");
            getRatings.mockRejectedValue(new RatingsLimitReachedError());
            await update();
            expect(getCodes()).toEqual(["ratingsUpdated", "ratingsLimitReached"]);
            expect(log.skipReason).toMatchObject({ code: "ratingsLimitReached" });
            expect(database.titles[0].ratingsLoadedAt).toBeNull();
        });

        it.each([
            { error: new RatingsKeyRejectedError(), code: "ratingsKeyRejected" },
            { error: new Error("fetch failed"), code: "ratingsFailed" },
        ])("fails and keeps the ratings: $code", async ({ error, code }) => {
            addTitle("1", { ratingsLoadedAt: daysAgo(6) });
            database.ratings.push({ ...imdb, title: "1", loadedAt: daysAgo(6) });
            getRatings.mockRejectedValue(error);
            await expect(update()).rejects.toThrow(error);
            expect(getCodes()).toEqual([code, "ratingsUpdated"]);
            expect(database.ratings).toHaveLength(1);
            expect(database.titles[0].ratingsLoadedAt).toEqual(daysAgo(6));
        });

        it("only deletes old ratings without a key", async () => {
            isConfigured.mockResolvedValue(false);
            addTitle("1");
            database.ratings.push(
                { ...imdb, title: "1", loadedAt: daysAgo(8) },
                { ...imdb, source: RatingSource.tmdb, title: "1", loadedAt: daysAgo(8) },
            );
            await update();
            expect(getRatings).not.toHaveBeenCalled();
            expect(log.skipReason).toMatchObject({ code: "ratingsKeyMissing" });
            expect(database.ratings.map(({ source }) => source)).toEqual(["tmdb"]);
        });

        it("does not save ratings for a title that was assigned to another entry in the meantime", async () => {
            addTitle("1");
            getRatings.mockImplementation(async () => {
                database.titles[0].imdbId = "tt2";
                return { ratings: new Map([["tt1", [imdb]]]), isLimitReached: false };
            });
            await update();
            expect(database.ratings).toEqual([]);
            expect(database.titles[0].ratingsLoadedAt).toBeNull();
        });

        it("saves nothing after it was stopped", async () => {
            addTitle("1");
            getRatings.mockImplementation(async () => {
                controller.abort();
                return { ratings: new Map([["tt1", [imdb]]]), isLimitReached: false };
            });
            await expect(update()).rejects.toThrow();
            expect(database.ratings).toEqual([]);
            expect(log.problemCount).toBe(0);
        });
    });

    describe("ratings of a title", () => {
        const createTitle = (...ratings: [RatingSource, number][]) =>
            ({
                ratings: { loadItems: async () => ratings.map(([source, days]) => ({ source, loadedAt: daysAgo(days) })) },
            }) as unknown as Title;
        const getSources = async (title: Title) => (await service.getRatings(title)).map(({ source }) => source);

        it("puts the main rating first", async () => {
            settings.mainRatingSource = RatingSource.metacritic;
            const title = createTitle([RatingSource.tmdb, 1], [RatingSource.metacritic, 1], [RatingSource.imdb, 1]);
            await expect(getSources(title)).resolves.toEqual(["metacritic", "imdb", "tmdb"]);
            await expect(service.getMainRating(title)).resolves.toMatchObject({ source: "metacritic" });
            await expect(service.getProviderInfo(title)).resolves.toEqual({ name: "Example", url: "https://example.com" });
        });

        it("uses TMDB if the main source is missing", async () => {
            const title = createTitle([RatingSource.metacritic, 1], [RatingSource.tmdb, 1]);
            await expect(getSources(title)).resolves.toEqual(["tmdb", "metacritic"]);
            await expect(service.getMainRating(title)).resolves.toMatchObject({ source: "tmdb" });
        });

        it("has no main rating if TMDB is missing too", async () => {
            const title = createTitle([RatingSource.metacritic, 1]);
            await expect(getSources(title)).resolves.toEqual(["metacritic"]);
            await expect(service.getMainRating(title)).resolves.toBeNull();
        });

        it("hides ratings that are too old, except for the one of TMDB", async () => {
            const title = createTitle([RatingSource.imdb, 7.1], [RatingSource.tmdb, 20]);
            await expect(getSources(title)).resolves.toEqual(["tmdb"]);
            await expect(service.getProviderInfo(title)).resolves.toBeNull();
        });
    });
});
