import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";
import { Settings, SETTINGS_ID } from "@src/settings/entities/settings.entity";
import { SettingsService } from "@src/settings/settings.service";
import type { TaskRunContext } from "@src/tasks/task-log";
import { randomUUID } from "crypto";
import { promisify } from "util";
import { gunzip } from "zlib";

import { AnimeName } from "../entities/anime-name.entity";
import { TitleType } from "../entities/library.enums";
import { MetadataProvider } from "../metadata/metadata-provider";
import { MAX_YEAR_DIFFERENCE, normalizeName } from "../metadata/pick-best-match";
import { findAnimePlace, findSeasonKey, getAnimeKey, pickCertainNames, readAnimeNames } from "./anime-names";

const NAMES_URL = "https://anidb.net/api/anime-titles.xml.gz";
const MAPPINGS_URL = "https://raw.githubusercontent.com/Anime-Lists/anime-lists/master/anime-list-master.xml";
const TIMEOUT_MS = 60_000;
/** AniDB blocks clients that load the list more than once a day. A little shorter, so that a daily task never skips a day. */
const MIN_AGE_MS = 23 * 60 * 60 * 1000;
const NAMES_PER_INSERT = 2000;
const MIN_SEARCH_LENGTH = 3;
/** The metadata source is requested for each of them. */
const MAX_SEARCH_RESULTS = 8;

export interface DetectedName {
    type: keyof typeof TitleType;
    title: string;
    year?: number | null;
    season?: number | null;
    alternativeTitle?: string | null;
    alternativeYear?: number | null;
}

export interface RecognizedAnime {
    /** Key of the names in the list */
    key: string;
    title: string;
    year?: number | null;
    /** Missing if several anime have this name, or if the year cannot be checked. Then files stay in the title that they already have. */
    metadataId?: string;
}

/** Names of all anime in many languages, which are stored because AniDB has no search. */
@Injectable()
export class AnimeListService {
    private readonly logger = new Logger(AnimeListService.name);
    // A scan and the task can need the list at the same time
    private isLoading = false;

    constructor(
        private readonly entityManager: EntityManager,
        private readonly settingsService: SettingsService,
        private readonly metadataProvider: MetadataProvider,
    ) {}

    /** Changes when scans have to recognize all anime again. `null` if they don't use the list. */
    async getVersion(): Promise<Date | null> {
        const { isAnimeListUsed, animeListLoadedAt } = await this.settingsService.get();
        return (isAnimeListUsed && animeListLoadedAt) || null;
    }

    private countNames(): Promise<number> {
        return this.entityManager.fork().count(AnimeName);
    }

    /** Throws if a list cannot be loaded. The previous names then stay. */
    async update({ log, skip, signal }: Pick<TaskRunContext, "log" | "skip" | "signal">): Promise<void> {
        if (!(await this.settingsService.get()).isAnimeListUsed) {
            skip("animeListIsOff", {});
            return;
        }
        if (this.isLoading) {
            skip("animeListAlreadyLoading", {});
            return;
        }
        this.isLoading = true;
        try {
            const { animeListRequestedAt, animeListLoadedAt } = await this.settingsService.get();
            if (animeListRequestedAt && animeListRequestedAt.getTime() + MIN_AGE_MS > Date.now()) {
                const nextUpdateAt = new Date(animeListRequestedAt.getTime() + MIN_AGE_MS).toISOString();
                if (animeListLoadedAt && animeListLoadedAt >= animeListRequestedAt) {
                    skip("animeListLoadedRecently", { loadedAt: animeListLoadedAt.toISOString(), nextUpdateAt });
                } else {
                    skip("animeListLastLoadFailed", { nextUpdateAt });
                }
                return;
            }
            await this.load({ log, signal });
        } finally {
            this.isLoading = false;
        }
    }

    /** Loads the list before the first scan, because its task may run much later. Without it, anime are only searched in the metadata source. */
    async ensureLoaded({ log, signal }: Pick<TaskRunContext, "log" | "signal">): Promise<void> {
        if (!(await this.settingsService.get()).isAnimeListUsed || (await this.countNames()) > 0) {
            return;
        }
        try {
            // Only the list is skipped, not the scan
            await this.update({ log, skip: log, signal });
        } catch (error) {
            signal.throwIfAborted();
            log("animeListFailed", { error: error instanceof Error ? error.message : String(error) });
        }
    }

    /** Contains only anime that are in the list. `isComplete` is `false` if the year of an anime could not be checked. */
    async recognizeAll<Detected extends DetectedName>(
        files: Detected[],
        signal: AbortSignal,
    ): Promise<{ results: Map<Detected, RecognizedAnime>; isComplete: boolean }> {
        const results = new Map<Detected, RecognizedAnime>();
        const known = new Map<string, RecognizedAnime | null>();
        let isComplete = true;
        for (const detected of files) {
            signal.throwIfAborted();
            const { type, title, year, season, alternativeTitle, alternativeYear } = detected;
            const key = JSON.stringify([type, title, year, season == null, alternativeTitle, alternativeYear]);
            let anime = known.get(key);
            if (anime === undefined) {
                const result = await this.recognize(detected);
                anime = result.anime;
                isComplete &&= result.isCertain;
                known.set(key, anime);
            }
            if (anime) {
                results.set(detected, anime);
            }
        }
        return { results, isComplete };
    }

    /** Returns the anime with this name, except for those from another year. Throws if the year cannot be checked. */
    async find(name: string, year: number | null | undefined, type: TitleType): Promise<AnimeName[]> {
        return this.filterByYear(await this.findByKey(getAnimeKey(name), type), year, type);
    }

    /** Returns the IDs in the metadata source of anime whose name starts with the text, the most similar ones first. */
    async searchIds(text: string, type: TitleType): Promise<string[]> {
        const key = getAnimeKey(text);
        if (key.length < MIN_SEARCH_LENGTH || !(await this.settingsService.get()).isAnimeListUsed) {
            return [];
        }
        // Not in the middle, because keys have no spaces and `naruto` is also part of `harukanaru toki`. Nothing has to be escaped in them.
        const names = await this.entityManager.fork().find(AnimeName, { type, key: { $like: `${key}%` } }, { fields: ["key", "metadataId"] });
        names.sort((a, b) => a.key.length - b.key.length || Number(a.metadataId) - Number(b.metadataId));
        return [...new Set(names.map(({ metadataId }) => metadataId))].slice(0, MAX_SEARCH_RESULTS);
    }

    private async findByKey(key: string, type: TitleType): Promise<AnimeName[]> {
        return key && (await this.settingsService.get()).isAnimeListUsed ? this.findNames(key, type) : [];
    }

    /** Also works if the list is turned off, so that anime that are already recognized stay as they are. */
    async findNames(key: string, type: TitleType): Promise<AnimeName[]> {
        return this.entityManager.fork().find(AnimeName, { key, type }, { orderBy: { anidbId: "asc" } });
    }

    /** Returns all anime that belong to an entry of the metadata source. */
    async findParts(metadataId: string, type: TitleType): Promise<AnimeName[]> {
        return this.entityManager.fork().find(AnimeName, { metadataId, type });
    }

    /** Uses the name of the folder, or the one of the files if it is more precise or only that one is known. */
    private async recognize(detected: DetectedName): Promise<{ anime: RecognizedAnime | null; isCertain: boolean }> {
        const type = TitleType[detected.type];
        const byFolder = { title: detected.title, year: detected.year, names: await this.findByKey(getAnimeKey(detected.title), type) };
        const byFile = detected.alternativeTitle
            ? {
                  title: detected.alternativeTitle,
                  year: detected.alternativeYear,
                  names: await this.findByKey(getAnimeKey(detected.alternativeTitle), type),
              }
            : byFolder;
        // For example `Digimon/Digimon.Frontier.S01E01.mkv`
        const isMorePrecise = normalizeName(byFile.title).startsWith(`${normalizeName(byFolder.title)} `);
        const { title, year, names } = byFile.names.length > 0 && (isMorePrecise || byFolder.names.length === 0) ? byFile : byFolder;
        if (names.length === 0) {
            return { anime: null, isCertain: true };
        }

        const anime = { key: getAnimeKey(title), title, year };
        try {
            const seasonOfYear = detected.season == null ? await this.findSeasonOfYear(names, year ?? detected.year, type) : undefined;
            if (seasonOfYear) {
                return { anime: { ...anime, ...seasonOfYear }, isCertain: true };
            }
            const ids = new Set((await this.filterByYear(names, year ?? detected.year, type)).map(({ metadataId }) => metadataId));
            return { anime: ids.size > 0 ? { ...anime, metadataId: ids.size === 1 ? [...ids][0] : undefined } : null, isCertain: true };
        } catch (error) {
            this.logger.warn(`Cannot check the year of the anime ${title}`, error);
            return { anime: { ...anime, metadataId: undefined }, isCertain: false };
        }
    }

    /**
     * Without a season, the year can be the only hint for a later one, for example in `My Hero Academia (2017) - 01`. Returns a name
     * that only stands for this season, because the one of the file also stands for the first one.
     */
    private async findSeasonOfYear(
        names: AnimeName[],
        year: number | null | undefined,
        type: TitleType,
    ): Promise<{ key: string; metadataId: string } | undefined> {
        if (!year || type !== TitleType.series) {
            return undefined;
        }
        const found: { key: string; metadataId: string }[] = [];
        for (const metadataId of new Set(pickCertainNames(names).map((name) => name.metadataId))) {
            if ((findAnimePlace(names, metadataId)?.season ?? 1) !== 1) {
                continue;
            }
            const release = await this.metadataProvider.getReleaseYears(type, metadataId);
            const seasons = (release?.seasons ?? []).filter((season) => season.season > 0 && season.year === year).map(({ season }) => season);
            // The year of the series fits better than the one of a later season
            if (release?.year === year || seasons.includes(1)) {
                return undefined;
            }
            const key = seasons.length === 1 ? findSeasonKey(await this.findParts(metadataId, type), metadataId, seasons[0]) : undefined;
            if (key) {
                found.push({ key, metadataId });
            }
        }
        return found.length === 1 ? found[0] : undefined;
    }

    /** AniDB does not publish the years. Without this check, a remake would become the old series with the same name. */
    private async filterByYear(names: AnimeName[], year: number | null | undefined, type: TitleType): Promise<AnimeName[]> {
        if (!year) {
            return pickCertainNames(names);
        }
        const differences = new Map<string, number>();
        for (const metadataId of new Set(names.map((name) => name.metadataId))) {
            const release = await this.metadataProvider.getReleaseYears(type, metadataId);
            // Folders contain the year of the series or the one of the season
            const seasons = names.filter((name) => name.metadataId === metadataId).map(({ season }) => season);
            const years = [release?.year, ...(release?.seasons ?? []).filter(({ season }) => seasons.includes(season)).map(({ year }) => year)];
            differences.set(metadataId, Math.min(...years.map((releaseYear) => (releaseYear ? Math.abs(releaseYear - year) : Infinity))));
        }
        const smallest = Math.min(...differences.values());
        return smallest <= MAX_YEAR_DIFFERENCE ? pickCertainNames(names.filter(({ metadataId }) => differences.get(metadataId) === smallest)) : [];
    }

    private async load({ log, signal }: Pick<TaskRunContext, "log" | "signal">): Promise<void> {
        // AniDB comes last, so that nothing is requested there if the other list fails
        const mappings = (await download(MAPPINGS_URL, signal)).toString();
        // Before the request, because AniDB also counts the ones that fail
        await this.settingsService.update({ animeListRequestedAt: new Date() });
        const compressedNames = await download(NAMES_URL, signal);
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
            await em.upsert(Settings, { id: SETTINGS_ID, animeListLoadedAt: new Date() });
        });
        log("animeListUpdated", { names: names.length });
    }
}

async function download(url: string, signal: AbortSignal): Promise<Buffer> {
    const response = await fetch(url, {
        headers: { "user-agent": "Kodiac" },
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    if (!response.ok) {
        throw new Error(`${new URL(url).host} responded with ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
}
