import { EntityManager, ref } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";
import { MediaServiceClient, MediaServiceError } from "@src/media/media-service.client";
import type { components } from "@src/media/media-service.generated";
import { TaskName } from "@src/tasks/entities/task.enums";
import type { TaskRunContext, WriteTaskLog } from "@src/tasks/task-log";
import { TaskRunService } from "@src/tasks/task-run.service";

import { AnimeListService, type RecognizedAnime } from "../anime/anime-list.service";
import { LibraryScanPhase, type LibraryScanProgress } from "../dto/library-scan-progress.object";
import { hasSameFiles, Library } from "../entities/library.entity";
import {
    LibraryScanError,
    LibraryScanStatus,
    LibraryType,
    MatchSource,
    MediaFileProblem,
    MetadataStatus,
    TitleType,
} from "../entities/library.enums";
import { MediaFile } from "../entities/media-file.entity";
import { Title } from "../entities/title.entity";
import { haveSharedFolder } from "../library.service";
import { hasSameTracks } from "../media-file-tracks";
import { getDetectedKey } from "../metadata/pick-best-match";
import { TitleMetadataService } from "../metadata/title-metadata.service";

type ListedFile = Omit<components["schemas"]["ListedFile"], "detected"> & { detected?: Detected | null };
type Detected = components["schemas"]["Detected"] & { anime?: RecognizedAnime };
type MediaInfo = components["schemas"]["MediaInfo"];

type ManualAssignment = Pick<MediaFile, "title" | "detectedSeason" | "detectedEpisodes" | "problem">;

const FILES_PER_ANALYSIS = 16;
const FILES_PER_ASSIGNMENT = 100;
const PARALLEL_TITLES = 4;
const DAY_MS = 24 * 60 * 60 * 1000;
const RETRY_NOT_FOUND_AFTER_MS = DAY_MS;
const RELOAD_METADATA_AFTER_MS = 30 * DAY_MS;

interface ActiveScan extends Pick<LibraryScanProgress, "phase" | "done" | "total"> {
    /** Stops only this scan */
    controller: AbortController;
    /** Also aborted when the task that started the scan is stopped */
    signal: AbortSignal;
}

interface ScanContext {
    log: WriteTaskLog;
    scan: ActiveScan;
}

class ScanError extends Error {
    constructor(readonly code: LibraryScanError) {
        super(code);
    }
}

@Injectable()
export class LibraryScanService {
    private readonly logger = new Logger(LibraryScanService.name);
    // Scans run one after another, so that they don't compete for the disks
    private queue: Promise<void> = Promise.resolve();
    private readonly activeScans = new Map<string, ActiveScan>();

    constructor(
        private readonly entityManager: EntityManager,
        private readonly mediaServiceClient: MediaServiceClient,
        private readonly taskRunService: TaskRunService,
        private readonly titleMetadataService: TitleMetadataService,
        private readonly animeListService: AnimeListService,
    ) {}

    /** Starts a scan in the background. Without `task`, it is saved as a run of its own. Returns `false` if the library is already being scanned. */
    async start(library: Library, task?: TaskRunContext): Promise<boolean> {
        const startedScans = await this.entityManager
            .fork()
            .nativeUpdate(
                Library,
                { id: library.id, scanStatus: { $ne: LibraryScanStatus.running } },
                { scanStatus: LibraryScanStatus.running, scanError: null },
            );
        if (startedScans > 0) {
            const controller = new AbortController();
            const scan: ActiveScan = {
                controller,
                signal: task ? AbortSignal.any([controller.signal, task.signal]) : controller.signal,
                phase: LibraryScanPhase.waiting,
                done: 0,
                total: 0,
            };
            this.activeScans.set(library.id, scan);
            this.queue = this.queue.then(() => this.run(library, scan, task));
        }
        return startedScans > 0;
    }

    /** The scan ends as soon as it has finished its current step. What it has done so far is kept. */
    async stop(libraryId: string): Promise<void> {
        const scan = this.activeScans.get(libraryId);
        scan?.controller.abort();
        if (scan?.phase === LibraryScanPhase.waiting) {
            this.activeScans.delete(libraryId);
            await this.setIdle(libraryId);
        }
    }

    getProgress(libraryId: string): LibraryScanProgress | null {
        const scan = this.activeScans.get(libraryId);
        return scan ? { phase: scan.phase, done: scan.done, total: scan.total, isStopping: scan.signal.aborted } : null;
    }

    /** Also scans the other libraries that use the same folders, otherwise they would still contain moved or deleted files. */
    async startWithSharedFolders(library: Library): Promise<void> {
        await this.start(library);
        const others = await this.entityManager.fork().find(Library, { id: { $ne: library.id } });
        for (const other of others.filter(({ folders }) => haveSharedFolder(folders, library.folders))) {
            await this.start(other);
        }
    }

    async startAll(): Promise<void> {
        for (const library of await this.entityManager.fork().findAll(Library)) {
            await this.start(library);
        }
    }

    async markInterruptedScans(): Promise<void> {
        await this.entityManager
            .fork()
            .nativeUpdate(
                Library,
                { scanStatus: LibraryScanStatus.running },
                { scanStatus: LibraryScanStatus.failed, scanError: LibraryScanError.interrupted },
            );
    }

    /** Scans all libraries one after the other. Throws if a scan failed or the task is stopped. */
    async scanAll(task: TaskRunContext): Promise<void> {
        const libraries = await this.entityManager.fork().findAll(Library);
        let startedScans = 0;
        for (const library of libraries) {
            task.signal.throwIfAborted();
            if (await this.start(library, task)) {
                startedScans++;
                await this.queue;
            } else {
                task.log("libraryAlreadyScanning", { library: library.name });
            }
        }
        task.signal.throwIfAborted();
        if (startedScans === 0) {
            task.skip(libraries.length > 0 ? "allLibrariesAlreadyScanning" : "noLibraries", {});
            return;
        }
        const failedScans = await this.entityManager.fork().count(Library, { scanStatus: LibraryScanStatus.failed });
        if (failedScans > 0) {
            throw new Error(`${failedScans} libraries could not be scanned`);
        }
    }

    private async run(library: Library, scan: ActiveScan, task?: TaskRunContext): Promise<void> {
        try {
            if (this.activeScans.get(library.id) !== scan) {
                // Stopped while it was waiting
                task?.log("libraryScanStopped", { library: library.name });
            } else if (task) {
                await this.runScan(library, scan, task);
                if (scan.controller.signal.aborted) {
                    task.log("libraryScanStopped", { library: library.name });
                }
            } else {
                scan.phase = LibraryScanPhase.listing;
                await this.taskRunService.execute({
                    task: TaskName.scanLibraries,
                    isManual: true,
                    libraryName: library.name,
                    controller: scan.controller,
                    run: async (context) => {
                        const error = await this.runScan(library, scan, context);
                        scan.signal.throwIfAborted();
                        if (error) {
                            throw new Error(`The library could not be scanned: ${error}`);
                        }
                    },
                });
            }
        } catch (error) {
            // Must not fail, because the next scan in the queue would not start
            this.logger.error(`Cannot save the result of the scan of library ${library.id}`, error);
            // Otherwise the library could not be scanned again
            await this.finish(library.id, LibraryScanError.unknown).catch((error) => this.logger.error(error));
        } finally {
            // A new scan can already be waiting
            if (this.activeScans.get(library.id) === scan) {
                this.activeScans.delete(library.id);
            }
        }
    }

    private async runScan({ id: libraryId, name }: Library, scan: ActiveScan, { log, runId }: TaskRunContext): Promise<LibraryScanError | null> {
        scan.phase = LibraryScanPhase.listing;
        if (runId) {
            await this.entityManager.fork().nativeUpdate(Library, { id: libraryId }, { scanRun: runId });
        }
        const error = await this.scan(libraryId, { log, scan });
        if (scan.signal.aborted) {
            await this.setIdle(libraryId);
            return null;
        }
        if (error) {
            log("libraryScanFailed", { library: name, error });
        }
        await this.finish(libraryId, error);
        return error;
    }

    private async setIdle(libraryId: string): Promise<void> {
        await this.entityManager.fork().nativeUpdate(Library, { id: libraryId }, { scanStatus: LibraryScanStatus.idle });
    }

    private async scan(libraryId: string, context: ScanContext): Promise<LibraryScanError | null> {
        const changedTitleIds = new Set<string>();
        try {
            context.scan.signal.throwIfAborted();
            const library = await this.entityManager.fork().findOneOrFail(Library, libraryId);
            if (library.type === LibraryType.anime) {
                await this.animeListService.ensureLoaded({ log: context.log, signal: context.scan.signal });
            }
            const animeListVersion = library.type === LibraryType.anime ? await this.animeListService.getVersion() : null;
            // Without the list, anime that are already recognized stay as they are. They are checked again when it is turned on.
            const isAnimeListChanged = animeListVersion !== null && library.scannedAnimeListAt?.getTime() !== animeListVersion.getTime();
            const { isComplete } = await this.syncFiles(library, changedTitleIds, {
                ...context,
                isAnimeListUsed: animeListVersion !== null,
                isAnimeListChanged,
            });
            const refreshedTitleIds = await this.refreshTitles(library, changedTitleIds, context);
            await this.deleteEmptyTitles(libraryId);
            if (isAnimeListChanged) {
                await this.placeAnimeAgain(library, refreshedTitleIds, context);
            }
            // The next scan checks all anime again if the list was turned off or if one of them could not be checked
            const scannedAnimeListAt = isComplete ? animeListVersion : null;
            await this.entityManager.fork().nativeUpdate(Library, { id: libraryId }, { scannedAnimeListAt });

            const currentLibrary = await this.entityManager.fork().findOneOrFail(Library, libraryId);
            // The type or folders were changed during the scan
            return hasSameFiles(currentLibrary, library) ? null : await this.scan(libraryId, context);
        } catch (error) {
            if (context.scan.signal.aborted) {
                await this.finishLater(changedTitleIds);
                await this.deleteEmptyTitles(libraryId);
                return null;
            }
            this.logger.error(`Scan of library ${libraryId} failed`, error);
            return getErrorCode(error);
        }
    }

    /** The next scan does not see these files as changed, so they are assigned now and it only loads the metadata. */
    private async finishLater(titleIds: Set<string>): Promise<void> {
        const ids = [...titleIds];
        await this.entityManager.fork().nativeUpdate(Title, { id: { $in: ids }, metadataStatus: MetadataStatus.matched }, { metadataLoadedAt: null });
        for (const id of ids) {
            await this.titleMetadataService
                .refresh(id, { loadMetadata: false })
                .catch((error) => this.logger.error(`Cannot assign the files of title ${id}`, error));
        }
    }

    private async finish(libraryId: string, scanError: LibraryScanError | null): Promise<void> {
        await this.entityManager
            .fork()
            .nativeUpdate(
                Library,
                { id: libraryId },
                scanError ? { scanStatus: LibraryScanStatus.failed, scanError } : { scanStatus: LibraryScanStatus.idle, scannedAt: new Date() },
            );
    }

    /** Adds the IDs of the titles that got or lost files to `changedTitleIds`. */
    private async syncFiles(
        library: Library,
        changedTitleIds: Set<string>,
        context: ScanContext & { isAnimeListUsed: boolean; isAnimeListChanged: boolean },
    ): Promise<{ isComplete: boolean }> {
        const { scan } = context;
        setProgress(scan, LibraryScanPhase.listing);
        const { files: listed, unreadable } = await this.listFiles(library, context.scan.signal);
        const em = this.entityManager.fork();
        const known = await em.find(
            MediaFile,
            { library },
            {
                fields: [
                    "path",
                    "size",
                    "modifiedAtMs",
                    "problem",
                    "title",
                    "animeKey",
                    "trackSettings",
                    "manualEdition",
                    "isAssignedManually",
                    "detectedSeason",
                    "detectedEpisodes",
                ],
            },
        );
        const isAnyFolderEmpty = library.folders.some(
            (folder) => !listed.some(({ path }) => isBelow(path, folder)) && known.some(({ path }) => isBelow(path, folder)),
        );
        if (isAnyFolderEmpty) {
            throw new ScanError(LibraryScanError.folderEmpty);
        }

        const knownByPath = new Map(known.map((file) => [file.path, file]));
        const added = listed.filter(({ path }) => !knownByPath.has(path));
        const modified = listed.filter((file) => {
            const existing = knownByPath.get(file.path);
            return existing && (existing.size !== file.size || existing.modifiedAtMs !== file.modifiedAt);
        });
        const withProblem = listed.filter((file) => knownByPath.get(file.path)?.problem && !modified.includes(file));

        const changed = [...added, ...modified, ...withProblem];
        const changedPaths = new Set(changed.map(({ path }) => path));
        const filesToAssign =
            library.scannedType === library.type && !context.isAnimeListChanged
                ? []
                : listed.filter(({ path }) => knownByPath.has(path) && !changedPaths.has(path));
        let isComplete = true;
        if (library.type === LibraryType.anime) {
            if (context.isAnimeListChanged) {
                // The list can contain them now
                await em.nativeUpdate(Title, { library, metadataStatus: MetadataStatus.notFound }, { isMatchOutdated: true });
            }
            if (context.isAnimeListUsed) {
                isComplete = await this.recognizeAnime([...changed, ...filesToAssign], context.scan.signal);
            } else {
                keepAnime([...changed, ...filesToAssign], knownByPath);
            }
            await this.updateOutdatedTitles(library, [...changed, ...filesToAssign]);
        }
        setProgress(scan, LibraryScanPhase.files, changed.length + filesToAssign.length);
        for (let start = 0; start < changed.length; start += FILES_PER_ANALYSIS) {
            context.scan.signal.throwIfAborted();
            const files = changed.slice(start, start + FILES_PER_ANALYSIS);
            await this.analyze(library, files, changedTitleIds, context);
            files.filter(({ path }) => !knownByPath.has(path)).forEach(({ path }) => context.log("fileAdded", { path }));
            files.filter((file) => modified.includes(file)).forEach(({ path }) => context.log("fileChanged", { path }));
            scan.done += files.length;
        }

        // Saving a file checks all loaded ones for changes, so that one large step would take very long
        for (let start = 0; start < filesToAssign.length; start += FILES_PER_ASSIGNMENT) {
            context.scan.signal.throwIfAborted();
            const files = filesToAssign.slice(start, start + FILES_PER_ASSIGNMENT);
            await this.assignAgain(library, files, changedTitleIds);
            scan.done += files.length;
        }

        const listedPaths = new Set(listed.map(({ path }) => path));
        const removed = known.filter(({ path }) => !listedPaths.has(path) && !unreadable.some((parent) => isBelow(path, parent)));
        for (const file of removed) {
            context.log("fileRemoved", { path: file.path });
            if (file.title) {
                changedTitleIds.add(file.title.id);
            }
            // Moving or renaming a file keeps its size and date
            const moved = added.find(({ size, modifiedAt }) => size === file.size && modifiedAt === file.modifiedAtMs);
            if (moved) {
                await em.nativeUpdate(
                    MediaFile,
                    { library, path: moved.path },
                    {
                        trackSettings: file.trackSettings,
                        manualEdition: file.manualEdition,
                        ...(file.isAssignedManually && file.title && getManualAssignment(file)),
                    },
                );
            }
        }
        await em.nativeDelete(MediaFile, { id: { $in: removed.map(({ id }) => id) } });

        // Files that cannot be read for now are still assigned with the old type
        if (unreadable.length === 0) {
            await em.nativeUpdate(Library, { id: library.id }, { scannedType: library.type });
        }

        context.log("libraryScanned", {
            library: library.name,
            files: listed.length,
            added: added.length,
            changed: modified.length,
            removed: removed.length,
        });
        return { isComplete };
    }

    /** Not before all titles are refreshed, because until then the files still have the episodes of their previous title. */
    private async deleteEmptyTitles(libraryId: string): Promise<void> {
        const em = this.entityManager.fork();
        const emptyTitles = await em.find(Title, { library: libraryId, files: { $none: {} } }, { fields: ["id"] });
        await em.nativeDelete(Title, { id: { $in: emptyTitles.map(({ id }) => id) } });
    }

    /** Returns paths relative to the media root. */
    private async listFiles({ folders, type }: Library, signal: AbortSignal): Promise<{ files: ListedFile[]; unreadable: string[] }> {
        const files: ListedFile[] = [];
        const unreadable: string[] = [];
        for (const folder of folders) {
            const list = await this.mediaServiceClient.listFiles({ folder, type }, signal);
            files.push(...list.files.map((file) => ({ ...file, path: `${folder}/${file.path}` })));
            // An empty path stands for the whole folder
            unreadable.push(...list.unreadable.map((path) => (path ? `${folder}/${path}` : folder)));
        }
        return { files, unreadable };
    }

    private async analyze(library: Library, files: ListedFile[], changedTitleIds: Set<string>, context: ScanContext): Promise<void> {
        const analyzed = await this.mediaServiceClient.analyzeFiles({ paths: files.map(({ path }) => path) }, context.scan.signal);
        const infoByPath = new Map(analyzed.map(({ path, info }) => [path, info]));

        const em = this.entityManager.fork();
        for (const { path, size, modifiedAt, detected: detectedFromPath } of files) {
            const file =
                (await em.findOne(MediaFile, { library, path }, { populate: ["episodes", "title"] })) ??
                em.create(MediaFile, { library: ref(library), path, size, modifiedAtMs: modifiedAt });
            if (file.title) {
                changedTitleIds.add(file.title.id);
            }

            const info = infoByPath.get(path);
            const isAssignedManually = file.isAssignedManually && Boolean(file.title);
            const detected = isAssignedManually ? null : detectedFromPath;
            // Without tracks, the file could not be read last time and may be the same as before
            const hadTracks = file.audioStreams.length > 0 || file.subtitleStreams.length > 0;
            if (info && hadTracks && !hasSameTracks(file, getMediaInfo(info))) {
                file.trackSettings = {};
            }
            // Damaged files don't create titles, but a file that is unreadable for now keeps its title
            const title = detected && (info || file.title) ? await this.findOrCreateTitle(em, library, detected, file) : null;
            if (title) {
                changedTitleIds.add(title.id);
            }
            const problem = getProblem(info, isAssignedManually || Boolean(detected));
            if (problem) {
                context.log("fileNotProcessed", { path, problem });
            }
            em.assign(file, {
                size,
                modifiedAtMs: modifiedAt,
                detectedEdition: detectedFromPath?.edition ?? null,
                ...(!isAssignedManually && {
                    title,
                    detectedSeason: detected?.season ?? null,
                    detectedEpisodes: detected?.episodes ?? [],
                    animeKey: detected?.anime?.key ?? null,
                    isAssignedManually: false,
                }),
                ...getMediaInfo(info),
                problem,
                ignoredFileProblem: null,
            });
            if (!isAssignedManually) {
                removeOldEpisodes(file, title);
            }
            await em.flush();
        }
    }

    /** Files that stay the same movie or episode keep their title with all manual changes. */
    private async assignAgain(library: Library, files: ListedFile[], changedTitleIds: Set<string>): Promise<void> {
        const em = this.entityManager.fork();
        const known = await em.find(MediaFile, { library, path: { $in: files.map(({ path }) => path) } }, { populate: ["episodes", "title"] });
        const knownByPath = new Map(known.map((file) => [file.path, file]));
        for (const { path, detected } of files) {
            const file = knownByPath.get(path);
            if (!file) {
                continue;
            }
            file.detectedEdition = detected?.edition ?? null;
            if (file.isAssignedManually && file.title) {
                await em.flush();
                continue;
            }
            const title = detected ? await this.findOrCreateTitle(em, library, detected, file) : null;
            const detectedSeason = detected?.season ?? null;
            const detectedEpisodes = detected?.episodes ?? [];
            const animeKey = detected?.anime?.key ?? null;
            // Loading the metadata of all titles again would take very long
            const isChanged =
                file.title?.id !== title?.id ||
                (file.detectedSeason ?? null) !== detectedSeason ||
                (file.animeKey ?? null) !== animeKey ||
                file.detectedEpisodes.join() !== detectedEpisodes.join();
            if (isChanged) {
                for (const { id } of [file.title, title].filter((title) => title != null)) {
                    changedTitleIds.add(id);
                }
            }
            em.assign(file, {
                title,
                detectedSeason,
                detectedEpisodes,
                animeKey,
                problem: detected ? null : MediaFileProblem.notRecognized,
            });
            removeOldEpisodes(file, title);
            await em.flush();
        }
    }

    /** AniDB has an own entry for each season. They become one title with the seasons of the metadata source. Returns `false` if an anime could not be checked. */
    private async recognizeAnime(files: ListedFile[], signal: AbortSignal): Promise<boolean> {
        const { results, isComplete } = await this.animeListService.recognizeAll(
            files.flatMap(({ detected }) => detected ?? []),
            signal,
        );
        for (const file of files) {
            const anime = file.detected && results.get(file.detected);
            if (file.detected && anime) {
                file.detected = { ...file.detected, anime };
            }
        }
        return isComplete;
    }

    /**
     * Corrects the titles before the files are assigned, so that other files of the same anime find them. If several titles
     * are the same anime, the others stay outdated and their files move to the first one.
     */
    private async updateOutdatedTitles(library: Library, files: ListedFile[]): Promise<void> {
        const em = this.entityManager.fork();
        const titles = await em.find(Title, { library }, { orderBy: { createdAt: "asc", id: "asc" } });
        const outdated = titles.filter(({ isMatchOutdated }) => isMatchOutdated);
        if (outdated.length === 0) {
            return;
        }

        const animeIds = new Map<string, string>();
        for (const { detected } of files) {
            if (detected?.anime?.metadataId && !detected.tmdbId) {
                const { type, anime } = detected;
                animeIds.set([TitleType[type], getDetectedKey(anime)].join("|"), detected.anime.metadataId);
            }
        }
        const getEntry = (type: TitleType, metadataId?: string | null) => `${type}|${metadataId}`;
        const assigned = new Set(titles.filter((title) => !outdated.includes(title)).map(({ type, metadataId }) => getEntry(type, metadataId)));
        for (const title of outdated) {
            const metadataId = animeIds.get([title.type, title.detectedKey].join("|"));
            if (metadataId && !assigned.has(getEntry(title.type, metadataId))) {
                assigned.add(getEntry(title.type, metadataId));
                await this.titleMetadataService.changeEntry(em, title, { metadataId, source: MatchSource.anidb });
            }
        }
        await em.flush();
    }

    private async findOrCreateTitle(em: EntityManager, library: Library, detected: Detected, file: MediaFile): Promise<Title> {
        const type = TitleType[detected.type];
        const tmdbId = detected.tmdbId ? String(detected.tmdbId) : undefined;

        const animeId = tmdbId ? undefined : detected.anime?.metadataId;
        const sameAnime = animeId
            ? await em.findOne(Title, { library, type, metadataId: animeId }, { orderBy: { createdAt: "asc", id: "asc" } })
            : null;
        const current = tmdbId ? null : await this.findTitleOfAnime(em, library, detected, file);
        if (current && (!animeId || !(await canJoinTitle(em, current, animeId)))) {
            return current;
        }
        if (current && sameAnime && current.metadataId === animeId) {
            return sameAnime;
        }
        const byPath = await em.findOne(Title, { library, type, detectedKey: getDetectedKey(detected) });
        // An ID in the path is always right, and titles that are already assigned or have manual changes keep their files
        const canJoin = !tmdbId && (!byPath || (await canJoinTitle(em, byPath, detected.anime?.metadataId)));
        // An ID in the path only counts for its own files, although another folder can have the same name
        const isOtherPath = byPath?.matchSource === MatchSource.path && byPath.metadataId !== animeId;
        if (sameAnime && (canJoin || isOtherPath)) {
            return sameAnime;
        }
        const anime = canJoin ? detected.anime : undefined;

        const { title: detectedName, year: detectedYear } = anime ?? detected;
        const detectedKey = getDetectedKey({ title: detectedName, year: detectedYear });
        const existing = anime ? await em.findOne(Title, { library, type, detectedKey }) : byPath;
        if (existing) {
            const isUncertain = existing.metadataStatus !== MetadataStatus.matched;
            const isManual = existing.matchSource === MatchSource.manual;
            if (tmdbId && !isManual && (isUncertain || existing.metadataId === tmdbId)) {
                await this.titleMetadataService.changeEntry(em, existing, { metadataId: tmdbId, source: MatchSource.path });
            }
            return existing;
        }
        return em.create(Title, {
            library: ref(library),
            type,
            detectedKey,
            detectedName,
            detectedYear,
            year: detectedYear,
            metadataId: tmdbId ?? anime?.metadataId,
            matchSource: tmdbId ? MatchSource.path : anime?.metadataId ? MatchSource.anidb : null,
        });
    }

    /**
     * Returns the title that already contains the file as this anime. A title that was assigned manually also gets new files of the
     * anime, because their folder can have another name.
     */
    private async findTitleOfAnime(em: EntityManager, library: Library, { type, year, anime }: Detected, file: MediaFile): Promise<Title | null> {
        if (!anime) {
            return null;
        }
        if (file.title) {
            const title = file.title.getEntity();
            return file.animeKey === anime.key && title.type === TitleType[type] ? title : null;
        }
        const assigned = await em.findOne(Title, {
            library,
            type: TitleType[type],
            matchSource: MatchSource.manual,
            files: { $some: { animeKey: anime.key, isAssignedManually: false } },
        });
        // A remake can have the same name
        const fileYear = anime.year ?? year;
        return assigned && (!fileYear || !assigned.detectedYear || fileYear === assigned.detectedYear) ? assigned : null;
    }

    /** Returns the IDs of the refreshed titles. */
    private async refreshTitles(library: Library, changedTitleIds: Set<string>, context: ScanContext): Promise<Set<string>> {
        const now = Date.now();
        const outdated = await this.entityManager.fork().find(
            Title,
            {
                library,
                files: { $some: {} },
                $or: [
                    { id: { $in: [...changedTitleIds] } },
                    { isMatchOutdated: true },
                    { metadataStatus: { $in: [MetadataStatus.pending, MetadataStatus.failed] } },
                    { metadataStatus: MetadataStatus.notFound, metadataLoadedAt: { $lt: new Date(now - RETRY_NOT_FOUND_AFTER_MS) } },
                    { metadataStatus: MetadataStatus.matched, metadataLoadedAt: { $lt: new Date(now - RELOAD_METADATA_AFTER_MS) } },
                    { metadataStatus: MetadataStatus.matched, metadataLoadedAt: null },
                ],
            },
            { fields: ["id"] },
        );

        const ids = outdated.map(({ id }) => id);
        const refreshedIds = new Set(ids);
        setProgress(context.scan, LibraryScanPhase.titles, ids.length);
        const refreshNext = async (): Promise<void> => {
            for (let id = ids.pop(); id && !context.scan.signal.aborted; id = ids.pop()) {
                await this.titleMetadataService.refresh(id, { loadMetadata: true, log: context.log });
                changedTitleIds.delete(id);
                context.scan.done++;
            }
        };
        await Promise.all(Array.from({ length: PARALLEL_TITLES }, refreshNext));
        // Not earlier, so that no title is still being refreshed
        context.scan.signal.throwIfAborted();
        return refreshedIds;
    }

    /** The place of an anime in the metadata source can change without a change of its files. */
    private async placeAnimeAgain(library: Library, refreshedTitleIds: Set<string>, context: ScanContext): Promise<void> {
        const titles = await this.entityManager
            .fork()
            .find(Title, { library, type: TitleType.series, files: { $some: { animeKey: { $ne: null } } } }, { fields: ["id"] });
        for (const { id } of titles.filter(({ id }) => !refreshedTitleIds.has(id))) {
            context.scan.signal.throwIfAborted();
            await this.titleMetadataService.refresh(id, { loadMetadata: false });
        }
    }
}

/** Without the list, files that are already recognized stay the same anime. */
function keepAnime(files: ListedFile[], knownByPath: ReadonlyMap<string, Pick<MediaFile, "animeKey">>): void {
    for (const file of files) {
        const key = knownByPath.get(file.path)?.animeKey;
        if (file.detected && key) {
            const { title, year } = file.detected;
            file.detected = { ...file.detected, anime: { key, title, year } };
        }
    }
}

function setProgress(scan: ActiveScan, phase: LibraryScanPhase, total = 0): void {
    Object.assign(scan, { phase, done: 0, total });
}

function isBelow(path: string, parent: string): boolean {
    return path === parent || path.startsWith(`${parent}/`);
}

/** `TitleMetadataService` only sets the episodes of files that belong to a series. Needs the loaded episodes. */
export function removeOldEpisodes(file: MediaFile, title: Title | null): void {
    if (title?.type !== TitleType.series) {
        file.episodes.removeAll();
    }
}

/**
 * Titles that are already assigned or have manual changes stay on their own. Only those that a scan has assigned to the same entry
 * `metadataId` become one, for example after an error of the metadata source.
 */
async function canJoinTitle(em: EntityManager, title: Title, metadataId?: string): Promise<boolean> {
    const isOtherEntry = title.metadataStatus === MetadataStatus.matched && (!metadataId || title.metadataId !== metadataId);
    if (isOtherEntry || title.matchSource === MatchSource.manual || title.matchSource === MatchSource.path) {
        return false;
    }
    await em.populate(title, ["translations", "seasons"]);
    // Changes of episodes move together with their files
    return (
        title.lockedFields.length === 0 &&
        title.lockedImages.length === 0 &&
        !title.sortName &&
        !title.translations.exists(({ lockedFields, isLogoLocked }) => lockedFields.length > 0 || isLogoLocked) &&
        !title.seasons.exists(({ isPosterLocked }) => isPosterLocked)
    );
}

function getManualAssignment({ title, detectedSeason, detectedEpisodes, problem }: ManualAssignment) {
    return { title: title?.id, detectedSeason, detectedEpisodes, problem, isAssignedManually: true };
}

function getProblem(info: MediaInfo | null | undefined, isRecognized: boolean): MediaFileProblem | null {
    if (!info) {
        return MediaFileProblem.unreadable;
    }
    return isRecognized ? null : MediaFileProblem.notRecognized;
}

function getMediaInfo(info: MediaInfo | null | undefined) {
    return {
        container: info?.container ?? null,
        durationMs: info?.durationMs ?? null,
        bitRate: info?.bitRate ?? null,
        videoStreams: info?.videoStreams ?? [],
        audioStreams: info?.audioStreams ?? [],
        subtitleStreams: info?.subtitleStreams ?? [],
    };
}

function getErrorCode(error: unknown): LibraryScanError {
    if (error instanceof ScanError) {
        return error.code;
    }
    if (error instanceof MediaServiceError) {
        return error.status === 404 ? LibraryScanError.folderNotFound : LibraryScanError.mediaServiceUnavailable;
    }
    return LibraryScanError.unknown;
}
