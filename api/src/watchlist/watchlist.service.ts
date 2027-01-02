import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Title } from "@src/library/entities/title.entity";
import { randomUUID } from "crypto";

import { WatchlistEntry } from "./entities/watchlist-entry.entity";

/** Stores what a viewer wants to watch later. */
@Injectable()
export class WatchlistService {
    constructor(private readonly entityManager: EntityManager) {}

    /** The last saved titles first. Leaves out titles without a file that can be played. */
    async findTitles(viewerId: string, limit: number): Promise<Title[]> {
        const entries = await this.entityManager.find(
            WatchlistEntry,
            { viewerId, title: { files: { $some: { problem: null } } } },
            { orderBy: { createdAt: "desc", id: "asc" }, limit, populate: ["title"] },
        );
        return entries.map(({ title }) => title.getEntity());
    }

    async findTitleIds(viewerId: string): Promise<string[]> {
        const entries = await this.entityManager.find(WatchlistEntry, { viewerId }, { orderBy: { createdAt: "desc", id: "asc" } });
        return entries.map(({ title }) => title.id);
    }

    /** Returns `false` if the title does not exist. */
    async update(viewerId: string, titleId: string, isSaved: boolean): Promise<boolean> {
        if (!isSaved) {
            await this.entityManager.nativeDelete(WatchlistEntry, { viewerId, title: titleId });
            return true;
        }
        if ((await this.entityManager.count(Title, titleId)) === 0) {
            return false;
        }
        // Clicks can arrive at the same time. The title keeps its place if it is saved already.
        await this.entityManager.upsert(
            WatchlistEntry,
            { id: randomUUID(), viewerId, title: titleId, createdAt: new Date() },
            { onConflictFields: ["viewerId", "title"], onConflictAction: "ignore" },
        );
        return true;
    }
}
