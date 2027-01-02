import { EntityManager, LockMode, QueryOrder } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { SettingsService } from "@src/settings/settings.service";
import type { TaskRunContext } from "@src/tasks/task-log";

import type { RatingsProviderInfo } from "../dto/ratings-provider-info.object";
import { MetadataStatus, RatingSource, type TitleType } from "../entities/library.enums";
import { Title } from "../entities/title.entity";
import { TitleRating } from "../entities/title-rating.entity";
import { createBatches, type OutdatedTitle } from "./create-batches";
import { type LoadedRatings, RatingsKeyRejectedError, RatingsLimitReachedError, RatingsProvider } from "./ratings-provider";
import { sortRatings } from "./sort-ratings";
import { RATINGS_EXPIRE_AFTER_DAYS } from "./weighted-rating-sql";

const DAY_MS = 24 * 60 * 60 * 1000;
// A daily task then loads them again after 6 days, even if it starts or reaches the title a bit earlier than the last time
const RELOAD_AFTER_MS = 5.5 * DAY_MS;

/** Ratings of other websites. The one of TMDB is loaded with the metadata. */
@Injectable()
export class RatingsService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly ratingsProvider: RatingsProvider,
        private readonly settingsService: SettingsService,
    ) {}

    /** The main rating comes first. */
    async getRatings(title: Title): Promise<TitleRating[]> {
        const { mainRatingSource } = await this.settingsService.get();
        const expiredBefore = getExpiredBefore();
        const ratings = await title.ratings.loadItems();
        return sortRatings(
            ratings.filter(({ source, loadedAt }) => source === RatingSource.tmdb || loadedAt >= expiredBefore),
            mainRatingSource,
        );
    }

    async getMainRating(title: Title): Promise<TitleRating | null> {
        const { mainRatingSource } = await this.settingsService.get();
        const [first] = await this.getRatings(title);
        // Other sources don't replace a missing main rating
        return first && [mainRatingSource, RatingSource.tmdb].includes(first.source) ? first : null;
    }

    async getProviderInfo(title: Title): Promise<RatingsProviderInfo | null> {
        const ratings = await this.getRatings(title);
        const { name, url } = this.ratingsProvider;
        return ratings.some(({ source }) => source !== RatingSource.tmdb) ? { name, url } : null;
    }

    /** Loads missing and old ratings until the daily limit is reached. The next run continues there. */
    async update({ log, skip, signal }: TaskRunContext): Promise<void> {
        const em = this.entityManager.fork();
        await em.nativeDelete(TitleRating, { source: { $ne: RatingSource.tmdb }, loadedAt: { $lt: getExpiredBefore() } });
        if (!(await this.ratingsProvider.isConfigured())) {
            skip("ratingsKeyMissing", {});
            return;
        }

        const provider = this.ratingsProvider.name;
        const batches = createBatches(await this.findOutdated(), this.ratingsProvider.maxTitlesPerRequest);
        const withoutImdbId = await em.count(Title, { metadataStatus: MetadataStatus.matched, imdbId: null });
        let updated = 0;
        let notFound = 0;
        let isLimitReached = false;
        try {
            while (batches.length > 0 && !isLimitReached) {
                signal.throwIfAborted();
                const [{ type, titles }] = batches;
                const imdbIds = [...new Set(titles.map(({ imdbId }) => imdbId))];
                const loaded = await this.ratingsProvider.getRatings(type, imdbIds, signal);
                signal.throwIfAborted();
                await this.save(type, imdbIds, loaded);
                batches.shift();

                const unknownTitles = titles.filter(({ imdbId }) => !loaded.ratings.get(imdbId)?.length);
                unknownTitles.forEach(({ name }) => log("ratingsNotFound", { title: name }));
                notFound += unknownTitles.length;
                updated += titles.length - unknownTitles.length;
                isLimitReached = loaded.isLimitReached;
            }
        } catch (error) {
            if (error instanceof RatingsLimitReachedError) {
                isLimitReached = true;
            } else {
                if (error instanceof RatingsKeyRejectedError) {
                    log("ratingsKeyRejected", { provider });
                } else if (!signal.aborted) {
                    log("ratingsFailed", { provider, error: getErrorText(error) });
                }
                throw error;
            }
        } finally {
            log("ratingsUpdated", { updated, notFound, withoutImdbId });
        }
        if (batches.length > 0) {
            const write = updated + notFound > 0 ? log : skip;
            write("ratingsLimitReached", { provider, waiting: batches.reduce((sum, { titles }) => sum + titles.length, 0) });
        }
    }

    /** Only keeps the ratings of TMDB. */
    async removeAll(): Promise<void> {
        await this.entityManager.fork().transactional(async (em) => {
            await em.nativeUpdate(Title, { ratingsLoadedAt: { $ne: null } }, { ratingsLoadedAt: null });
            await em.nativeDelete(TitleRating, { source: { $ne: RatingSource.tmdb } });
        });
    }

    /** New titles first, then the ones that were not loaded for the longest time. */
    private async findOutdated(): Promise<OutdatedTitle[]> {
        const titles = await this.entityManager.fork().find(
            Title,
            {
                imdbId: { $ne: null },
                $or: [{ ratingsLoadedAt: null }, { ratingsLoadedAt: { $lt: new Date(Date.now() - RELOAD_AFTER_MS) } }],
            },
            {
                fields: ["type", "imdbId", "ratingsLoadedAt", "detectedName"],
                orderBy: [{ ratingsLoadedAt: QueryOrder.ASC_NULLS_FIRST }, { createdAt: "desc" }],
            },
        );
        return titles.flatMap(({ type, imdbId, ratingsLoadedAt, detectedName }) =>
            imdbId ? [{ type, imdbId, isNew: !ratingsLoadedAt, name: detectedName }] : [],
        );
    }

    /** Also updates the same title in other libraries. */
    private async save(type: TitleType, imdbIds: string[], { ratings }: LoadedRatings): Promise<void> {
        const loadedAt = new Date();
        await this.entityManager.fork().transactional(async (em) => {
            // Locked and searched by the IMDb ID again, because the title can be assigned to another entry in the meantime
            const titles = await em.find(
                Title,
                { type, imdbId: { $in: imdbIds } },
                { fields: ["imdbId"], orderBy: { id: "asc" }, lockMode: LockMode.PESSIMISTIC_WRITE },
            );
            const ids = titles.map(({ id }) => id);
            await em.nativeDelete(TitleRating, { title: { $in: ids }, source: { $ne: RatingSource.tmdb } });
            const rows = titles.flatMap(({ id, imdbId }) =>
                (ratings.get(imdbId ?? "") ?? []).map((rating) => em.create(TitleRating, { ...rating, title: id, loadedAt })),
            );
            await em.persistAndFlush(rows);
            await em.nativeUpdate(Title, { id: { $in: ids } }, { ratingsLoadedAt: loadedAt });
        });
    }
}

function getExpiredBefore(): Date {
    return new Date(Date.now() - RATINGS_EXPIRE_AFTER_DAYS * DAY_MS);
}

function getErrorText(error: unknown): string {
    if (!(error instanceof Error)) {
        return String(error);
    }
    // `fetch` only says "fetch failed" and has the reason in `cause`
    const { cause } = error;
    return cause instanceof Error && "code" in cause ? `${error.message}: ${cause.code}` : error.message;
}
