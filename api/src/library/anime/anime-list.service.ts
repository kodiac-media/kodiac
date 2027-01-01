import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { SettingsService } from "@src/settings/settings.service";
import type { TaskRunContext } from "@src/tasks/task-log";
import { randomUUID } from "crypto";
import { promisify } from "util";
import { gunzip } from "zlib";

import { AnimeName } from "../entities/anime-name.entity";
import type { TitleType } from "../entities/library.enums";
import { normalizeName } from "../metadata/pick-best-match";
import { getAnimeKey, pickCertainNames, readAnimeNames } from "./anime-names";

const NAMES_URL = "https://anidb.net/api/anime-titles.xml.gz";
const MAPPINGS_URL = "https://raw.githubusercontent.com/Anime-Lists/anime-lists/master/anime-list-master.xml";
const TIMEOUT_MS = 60_000;
/** AniDB blocks clients that load the list more than once a day. A little shorter, so that a daily task never skips a day. */
const MIN_AGE_MS = 23 * 60 * 60 * 1000;
const NAMES_PER_INSERT = 2000;

interface DetectedName {
    title: string;
    year?: number | null;
    alternativeTitle?: string | null;
    alternativeYear?: number | null;
}

interface RecognizedAnime {
    title: string;
    year?: number | null;
    /** Empty if the anime is unknown */
    names: AnimeName[];
}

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

    /** Loads the list before the first scan, because its task may run much later. Without it, anime are only searched in the metadata source. */
    async ensureLoaded({ log, signal }: Pick<TaskRunContext, "log" | "signal">): Promise<void> {
        if ((await this.entityManager.fork().count(AnimeName)) > 0) {
            return;
        }
        try {
            await this.update({ log, signal });
        } catch (error) {
            signal.throwIfAborted();
            log("animeListFailed", { error: error instanceof Error ? error.message : String(error) });
        }
    }

    /** Returns the anime with the name of the folder, or with the one of the files if it is more precise or only that one is known. */
    async recognize(detected: DetectedName, type: TitleType): Promise<RecognizedAnime> {
        const { title, year, alternativeTitle, alternativeYear } = detected;
        const byFolder = { title, year, names: await this.find(title, type) };
        if (!alternativeTitle) {
            return byFolder;
        }
        const byFile = { title: alternativeTitle, year: alternativeYear, names: await this.find(alternativeTitle, type) };
        // For example `Digimon/Digimon.Frontier.S01E01.mkv`
        const isMorePrecise = normalizeName(alternativeTitle).startsWith(`${normalizeName(title)} `);
        return byFile.names.length > 0 && (isMorePrecise || byFolder.names.length === 0) ? byFile : byFolder;
    }

    async find(name: string, type: TitleType): Promise<AnimeName[]> {
        const key = getAnimeKey(name);
        return key ? pickCertainNames(await this.entityManager.fork().find(AnimeName, { key, type }, { orderBy: { anidbId: "asc" } })) : [];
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
