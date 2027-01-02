import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import type { Language } from "@src/library/entities/library.enums";
import { MediaFile } from "@src/library/entities/media-file.entity";
import { PlaybackState } from "@src/playback/entities/playback-state.entity";
import { PlaybackStateService } from "@src/playback/playback-state.service";
import { DEFAULT_VIEWER_ID } from "@src/playback/viewer-id.decorator";

import { fromJellyfinId } from "./ids";
import type { ItemKind } from "./items-query";
import { fromTicks } from "./jellyfin-item.mapper";
import { type ItemsPage, JellyfinItemsService } from "./jellyfin-items.service";
import { isStateStarted } from "./watch-conditions";

/** More than anyone continues. Limits the work for each request. */
const MAX_ITEMS = 100;

interface Page {
    offset: number;
    limit: number;
}

interface NextUpOptions extends Page {
    /** `null` if it is no ID */
    seriesId?: string | null;
    watchedSince?: Date;
    withStarted: boolean;
}

/** Body of the reports about the playback */
export interface PlaybackReport {
    ItemId?: unknown;
    MediaSourceId?: unknown;
    PositionTicks?: unknown;
    PlaySessionId?: unknown;
}

@Injectable()
export class JellyfinWatchService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly itemsService: JellyfinItemsService,
        private readonly playbackStateService: PlaybackStateService,
    ) {}

    /** What the viewer has not finished, the last watched first. Of a series, only the last watched episode. */
    async findStarted(kinds: ItemKind[] | undefined, { offset, limit }: Page, language: Language): Promise<ItemsPage> {
        const states = await this.entityManager.find(
            PlaybackState,
            {
                viewerId: DEFAULT_VIEWER_ID,
                [isStateStarted()]: true,
                $or: [{ title: { files: { $some: { problem: null } } } }, { episode: { files: { $some: { problem: null } } } }],
            },
            { orderBy: { lastWatchedAt: "desc" }, limit: MAX_ITEMS, populate: ["episode.season"] },
        );
        const lastOfSeries = new Map((await this.findLastWatchedOfSeries()).map(({ seriesId, episodeId }) => [seriesId, episodeId]));
        const ids = states
            .filter(({ title, episode }) => {
                if (kinds && !kinds.includes(title ? "Movie" : "Episode")) {
                    return false;
                }
                const entity = episode?.getEntity();
                return !entity || lastOfSeries.get(entity.season.getEntity().title.id) === entity.id;
            })
            .map(({ itemId }) => itemId);
        const uniqueIds = [...new Set(ids)];
        const Items = await this.itemsService.findByIds(uniqueIds.slice(offset, offset + limit), language);
        return { Items, TotalRecordCount: uniqueIds.length, StartIndex: offset };
    }

    /** The episode with which each series continues, the last watched series first. */
    async findNextUp({ seriesId, watchedSince, withStarted, offset, limit }: NextUpOptions, language: Language): Promise<ItemsPage> {
        if (seriesId === null) {
            return { Items: [], TotalRecordCount: 0, StartIndex: offset };
        }
        const watched = (await this.findLastWatchedOfSeries(seriesId)).filter(({ lastWatchedAt }) => !watchedSince || lastWatchedAt >= watchedSince);
        const seriesIds = watched.map((series) => series.seriesId).slice(0, MAX_ITEMS);
        const isNew = seriesId !== undefined && seriesIds.length === 0;
        const next = await this.playbackStateService.findItemsToWatch(DEFAULT_VIEWER_ID, isNew ? [seriesId] : seriesIds);
        const ids = next
            // Without this, a finished series would start again
            .filter(({ canContinue }) => canContinue || isNew)
            .filter(({ state }) => withStarted || !state?.resumePositionMs)
            .sort((a, b) => seriesIds.indexOf(a.title.id) - seriesIds.indexOf(b.title.id))
            .flatMap(({ episode }) => (episode ? [episode.id] : []));
        const Items = await this.itemsService.findByIds(ids.slice(offset, offset + limit), language);
        return { Items, TotalRecordCount: ids.length, StartIndex: offset };
    }

    async report({ ItemId, MediaSourceId, PositionTicks }: PlaybackReport): Promise<void> {
        const itemId = typeof ItemId === "string" ? fromJellyfinId(ItemId) : null;
        const fileId = typeof MediaSourceId === "string" ? fromJellyfinId(MediaSourceId) : null;
        // Apps report 0 before they have jumped to the position at which the viewer continues
        if (!itemId || typeof PositionTicks !== "number" || !(PositionTicks > 0)) {
            return;
        }
        const files = await this.entityManager.find(
            MediaFile,
            { problem: null, $or: [{ title: itemId }, { episodes: { id: itemId } }] },
            { orderBy: { path: "asc" } },
        );
        const file = files.find(({ id }) => id === fileId) ?? files.at(0);
        if (file?.durationMs) {
            await this.playbackStateService.report(DEFAULT_VIEWER_ID, {
                itemId,
                edition: file.edition ?? undefined,
                positionMs: fromTicks(PositionTicks),
                durationMs: file.durationMs,
            });
        }
    }

    private findLastWatchedOfSeries(seriesId?: string): Promise<{ seriesId: string; episodeId: string; lastWatchedAt: Date }[]> {
        return this.entityManager
            .execute<{ seriesId: string; episodeId: string; lastWatchedAt: string | Date }[]>(
                `select * from (
                    select distinct on (s."title") s."title" as "seriesId", e."id" as "episodeId", ps."lastWatchedAt"
                    from "PlaybackState" as ps join "Episode" as e on e."id" = ps."episode" join "Season" as s on s."id" = e."season"
                    where ps."viewerId" = ? ${seriesId ? `and s."title" = ?` : ""}
                    order by s."title", ps."lastWatchedAt" desc
                ) as "series" order by "lastWatchedAt" desc`,
                [DEFAULT_VIEWER_ID, ...(seriesId ? [seriesId] : [])],
            )
            .then((rows) => rows.map((row) => ({ ...row, lastWatchedAt: new Date(row.lastWatchedAt) })));
    }
}
