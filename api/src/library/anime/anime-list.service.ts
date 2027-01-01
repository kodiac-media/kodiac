import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { SettingsService } from "@src/settings/settings.service";
import type { TaskRunContext } from "@src/tasks/task-log";
import { randomUUID } from "crypto";
import { promisify } from "util";
import { gunzip } from "zlib";

import { AnimeName } from "../entities/anime-name.entity";
import { readAnimeNames } from "./anime-names";

const NAMES_URL = "https://anidb.net/api/anime-titles.xml.gz";
const MAPPINGS_URL = "https://raw.githubusercontent.com/Anime-Lists/anime-lists/master/anime-list-master.xml";
const TIMEOUT_MS = 60_000;
/** AniDB blocks clients that load the list more than once a day. A little shorter, so that a daily task never skips a day. */
const MIN_AGE_MS = 23 * 60 * 60 * 1000;
const NAMES_PER_INSERT = 2000;

/** Names of all anime in many languages, which are stored because AniDB has no search. */
@Injectable()
export class AnimeListService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly settingsService: SettingsService,
    ) {}

    /** Throws if a list cannot be loaded. The previous names then stay. */
    async update({ log, signal }: Pick<TaskRunContext, "log" | "signal">): Promise<void> {
        const { animeListLoadedAt } = await this.settingsService.get();
        if (animeListLoadedAt && Date.now() - animeListLoadedAt.getTime() < MIN_AGE_MS) {
            log("animeListUpToDate", {});
            return;
        }

        // AniDB comes last, so that nothing is loaded from there again if the other list fails
        const mappings = (await load(MAPPINGS_URL, signal)).toString();
        const compressedNames = await load(NAMES_URL, signal);
        // Also counts if the list cannot be read or saved, otherwise every scan would load it again
        await this.settingsService.update({ animeListLoadedAt: new Date() });
        const names = readAnimeNames((await promisify(gunzip)(compressedNames)).toString(), mappings);
        if (names.length === 0) {
            throw new Error("The list of anime contains no names");
        }
        signal.throwIfAborted();

        await this.entityManager.fork().transactional(async (em) => {
            await em.nativeDelete(AnimeName, {});
            for (let start = 0; start < names.length; start += NAMES_PER_INSERT) {
                const data = names.slice(start, start + NAMES_PER_INSERT).map((name) => ({ id: randomUUID(), ...name }));
                await em.insertMany(AnimeName, data);
            }
        });
        log("animeListUpdated", { names: names.length });
    }
}

async function load(url: string, signal: AbortSignal): Promise<Buffer> {
    const response = await fetch(url, {
        headers: { "user-agent": "Kodiac" },
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    if (!response.ok) {
        throw new Error(`${new URL(url).host} responded with ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
}
