import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Title } from "@src/library/entities/title.entity";
import { getIdentitySql, getPlayableSql } from "@src/library/title-list.service";
import { randomUUID } from "crypto";

import { WatchlistEntry } from "./entities/watchlist-entry.entity";

/** Stores what a viewer wants to watch later. */
@Injectable()
export class WatchlistService {
    constructor(private readonly entityManager: EntityManager) {}

    /** The last saved titles first. Without a limit, it returns all of them. */
    async findTitles(viewerId: string, limit?: number): Promise<Title[]> {
        // The same movie can be saved in several libraries
        const rows = await this.entityManager.execute<{ id: string }[]>(
            `select "id" from (
                select distinct on (${getIdentitySql("t")}) t."id", w."createdAt"
                from "WatchlistEntry" as w join "Title" as t on t."id" = w."title"
                where w."viewerId" = ? and ${getPlayableSql("t")}
                order by ${getIdentitySql("t")}, w."createdAt" desc, t."id"
            ) as saved order by "createdAt" desc, "id" limit ?`,
            [viewerId, limit ?? null],
        );
        const ids = rows.map(({ id }) => id);
        const titles = new Map((await this.entityManager.find(Title, { id: { $in: ids } })).map((title) => [title.id, title]));
        return ids.flatMap((id) => titles.get(id) ?? []);
    }

    async findTitleIds(viewerId: string): Promise<string[]> {
        const entries = await this.entityManager.find(WatchlistEntry, { viewerId });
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
