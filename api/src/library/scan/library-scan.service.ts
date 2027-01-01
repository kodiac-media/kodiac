import { EntityManager, ref } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";
import { MediaServiceClient, MediaServiceError } from "@src/media/media-service.client";
import type { components } from "@src/media/media-service.generated";
import type { TaskRunContext } from "@src/tasks/task-log";

import { hasSameFiles, Library } from "../entities/library.entity";
import { LibraryScanError, LibraryScanStatus, MediaFileProblem, MetadataStatus, TitleType } from "../entities/library.enums";
import { MediaFile } from "../entities/media-file.entity";
import { Title } from "../entities/title.entity";
import { haveSharedFolder } from "../library.service";
import { hasSameTracks } from "../media-file-tracks";
import { normalizeName } from "../metadata/pick-best-match";
import { TitleMetadataService } from "../metadata/title-metadata.service";

type ListedFile = components["schemas"]["ListedFile"];
type Detected = components["schemas"]["Detected"];
type MediaInfo = components["schemas"]["MediaInfo"];

type ManualAssignment = Pick<MediaFile, "title" | "detectedSeason" | "detectedEpisodes" | "problem">;

const FILES_PER_ANALYSIS = 16;
const FILES_PER_ASSIGNMENT = 100;
const PARALLEL_TITLES = 4;
const DAY_MS = 24 * 60 * 60 * 1000;
const RETRY_NOT_FOUND_AFTER_MS = DAY_MS;
const RELOAD_METADATA_AFTER_MS = 30 * DAY_MS;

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

    constructor(
        private readonly entityManager: EntityManager,
        private readonly mediaServiceClient: MediaServiceClient,
        private readonly titleMetadataService: TitleMetadataService,
    ) {}

    /** Starts a scan in the background. Returns `false` if the library is already being scanned. */
    async start(library: Library, task?: TaskRunContext): Promise<boolean> {
        const startedScans = await this.entityManager
            .fork()
            .nativeUpdate(
                Library,
                { id: library.id, scanStatus: { $ne: LibraryScanStatus.running } },
                { scanStatus: LibraryScanStatus.running, scanError: null },
            );
        if (startedScans > 0) {
            this.queue = this.queue.then(() => this.run(library, task));
        }
        return startedScans > 0;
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
        for (const library of await this.entityManager.fork().findAll(Library)) {
            task.signal.throwIfAborted();
            if (await this.start(library, task)) {
                await this.queue;
            } else {
                task.log("libraryAlreadyScanning", { library: library.name });
            }
        }
        task.signal.throwIfAborted();
        const failedScans = await this.entityManager.fork().count(Library, { scanStatus: LibraryScanStatus.failed });
        if (failedScans > 0) {
            throw new Error(`${failedScans} libraries could not be scanned`);
        }
    }

    private async run({ id: libraryId, name }: Library, task?: TaskRunContext): Promise<void> {
        try {
            const result = await this.scan(libraryId, task);
            if (task?.signal.aborted) {
                await this.entityManager.fork().nativeUpdate(Library, { id: libraryId }, { scanStatus: LibraryScanStatus.idle });
                return;
            }
            if (result) {
                task?.log("libraryScanFailed", { library: name, error: result });
            }
            await this.finish(libraryId, result);
        } catch (error) {
            // Must not fail, because the next scan in the queue would not start
            this.logger.error(`Cannot save the result of the scan of library ${libraryId}`, error);
        }
    }

    private async scan(libraryId: string, task?: TaskRunContext): Promise<LibraryScanError | null> {
        const changedTitleIds = new Set<string>();
        try {
            task?.signal.throwIfAborted();
            const library = await this.entityManager.fork().findOneOrFail(Library, libraryId);
            await this.syncFiles(library, changedTitleIds, task);
            await this.refreshTitles(library, changedTitleIds, task);

            const currentLibrary = await this.entityManager.fork().findOneOrFail(Library, libraryId);
            // The type or folders were changed during the scan
            return hasSameFiles(currentLibrary, library) ? null : await this.scan(libraryId, task);
        } catch (error) {
            if (task?.signal.aborted) {
                await this.finishLater(changedTitleIds);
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
    private async syncFiles(library: Library, changedTitleIds: Set<string>, task?: TaskRunContext): Promise<void> {
        const { files: listed, unreadable } = await this.listFiles(library, task?.signal);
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
        for (let start = 0; start < changed.length; start += FILES_PER_ANALYSIS) {
            task?.signal.throwIfAborted();
            const files = changed.slice(start, start + FILES_PER_ANALYSIS);
            await this.analyze(library, files, changedTitleIds, task);
            files.filter(({ path }) => !knownByPath.has(path)).forEach(({ path }) => task?.log("fileAdded", { path }));
            files.filter((file) => modified.includes(file)).forEach(({ path }) => task?.log("fileChanged", { path }));
        }

        if (library.scannedType !== library.type) {
            const changedPaths = new Set(changed.map(({ path }) => path));
            const unchanged = listed.filter(({ path }) => knownByPath.has(path) && !changedPaths.has(path));
            // Saving a file checks all loaded ones for changes, so that one large step would take very long
            for (let start = 0; start < unchanged.length; start += FILES_PER_ASSIGNMENT) {
                task?.signal.throwIfAborted();
                await this.assignAgain(library, unchanged.slice(start, start + FILES_PER_ASSIGNMENT), changedTitleIds);
            }
        }

        const listedPaths = new Set(listed.map(({ path }) => path));
        const removed = known.filter(({ path }) => !listedPaths.has(path) && !unreadable.some((parent) => isBelow(path, parent)));
        for (const file of removed) {
            task?.log("fileRemoved", { path: file.path });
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

        const emptyTitles = await em.find(Title, { library, files: { $none: {} } }, { fields: ["id"] });
        await em.nativeDelete(Title, { id: { $in: emptyTitles.map(({ id }) => id) } });
        task?.log("libraryScanned", {
            library: library.name,
            files: listed.length,
            added: added.length,
            changed: modified.length,
            removed: removed.length,
        });
    }

    /** Returns paths relative to the media root. */
    private async listFiles({ folders, type }: Library, signal?: AbortSignal): Promise<{ files: ListedFile[]; unreadable: string[] }> {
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

    private async analyze(library: Library, files: ListedFile[], changedTitleIds: Set<string>, task?: TaskRunContext): Promise<void> {
        const analyzed = await this.mediaServiceClient.analyzeFiles({ paths: files.map(({ path }) => path) }, task?.signal);
        const infoByPath = new Map(analyzed.map(({ path, info }) => [path, info]));

        const em = this.entityManager.fork();
        for (const { path, size, modifiedAt, detected: detectedFromPath } of files) {
            const file =
                (await em.findOne(MediaFile, { library, path }, { populate: ["episodes"] })) ??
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
            const title = detected && (info || file.title) ? await this.findOrCreateTitle(em, library, detected) : null;
            if (title) {
                changedTitleIds.add(title.id);
            }
            const problem = getProblem(info, isAssignedManually || Boolean(detected));
            if (problem) {
                task?.log("fileNotProcessed", { path, problem });
            }
            em.assign(file, {
                size,
                modifiedAtMs: modifiedAt,
                detectedEdition: detectedFromPath?.edition ?? null,
                ...(!isAssignedManually && {
                    title,
                    detectedSeason: detected?.season ?? null,
                    detectedEpisodes: detected?.episodes ?? [],
                    isAssignedManually: false,
                }),
                ...getMediaInfo(info),
                problem,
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
        const known = await em.find(MediaFile, { library, path: { $in: files.map(({ path }) => path) } }, { populate: ["episodes"] });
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
            const title = detected ? await this.findOrCreateTitle(em, library, detected) : null;
            const detectedSeason = detected?.season ?? null;
            const detectedEpisodes = detected?.episodes ?? [];
            // Loading the metadata of all titles again would take very long
            const isChanged =
                file.title?.id !== title?.id ||
                (file.detectedSeason ?? null) !== detectedSeason ||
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
                problem: detected ? null : MediaFileProblem.notRecognized,
            });
            removeOldEpisodes(file, title);
            await em.flush();
        }
    }

    private async findOrCreateTitle(em: EntityManager, library: Library, detected: Detected): Promise<Title> {
        const type = TitleType[detected.type];
        const detectedKey = [normalizeName(detected.title) || detected.title, detected.year].filter(Boolean).join("|");
        const metadataId = detected.tmdbId ? String(detected.tmdbId) : undefined;

        const existing = await em.findOne(Title, { library, type, detectedKey });
        if (existing) {
            if (metadataId && existing.metadataStatus !== MetadataStatus.matched) {
                existing.metadataId = metadataId;
            }
            return existing;
        }
        return em.create(Title, {
            library: ref(library),
            type,
            detectedKey,
            detectedName: detected.title,
            detectedYear: detected.year,
            year: detected.year,
            metadataId,
        });
    }

    private async refreshTitles(library: Library, changedTitleIds: Set<string>, task?: TaskRunContext): Promise<void> {
        const now = Date.now();
        const outdated = await this.entityManager.fork().find(
            Title,
            {
                library,
                $or: [
                    { metadataStatus: { $in: [MetadataStatus.pending, MetadataStatus.failed] } },
                    { metadataStatus: MetadataStatus.notFound, metadataLoadedAt: { $lt: new Date(now - RETRY_NOT_FOUND_AFTER_MS) } },
                    { metadataStatus: MetadataStatus.matched, metadataLoadedAt: { $lt: new Date(now - RELOAD_METADATA_AFTER_MS) } },
                    { metadataStatus: MetadataStatus.matched, metadataLoadedAt: null },
                ],
            },
            { fields: ["id"] },
        );

        const ids = [...new Set([...changedTitleIds, ...outdated.map(({ id }) => id)])];
        const refreshNext = async (): Promise<void> => {
            for (let id = ids.pop(); id && !task?.signal.aborted; id = ids.pop()) {
                await this.titleMetadataService.refresh(id, { loadMetadata: true, log: task?.log });
                changedTitleIds.delete(id);
            }
        };
        await Promise.all(Array.from({ length: PARALLEL_TITLES }, refreshNext));
        // Not earlier, so that no title is still being refreshed
        task?.signal.throwIfAborted();
    }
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
