import { registerEnumType } from "@nestjs/graphql";

export enum TaskLogLevel {
    info = "info",
    warning = "warning",
    error = "error",
}
registerEnumType(TaskLogLevel, { name: "TaskLogLevel" });

export enum TaskLogCode {
    libraryScanned = "libraryScanned",
    libraryScanFailed = "libraryScanFailed",
    libraryScanStopped = "libraryScanStopped",
    libraryAlreadyScanning = "libraryAlreadyScanning",
    allLibrariesAlreadyScanning = "allLibrariesAlreadyScanning",
    noLibraries = "noLibraries",
    fileAdded = "fileAdded",
    fileChanged = "fileChanged",
    fileRemoved = "fileRemoved",
    fileNotProcessed = "fileNotProcessed",
    metadataLoaded = "metadataLoaded",
    metadataNotFound = "metadataNotFound",
    metadataFailed = "metadataFailed",
    storingImagesIsOff = "storingImagesIsOff",
    imageDeleted = "imageDeleted",
    imagesChecked = "imagesChecked",
    ratingsKeyMissing = "ratingsKeyMissing",
    ratingsKeyRejected = "ratingsKeyRejected",
    ratingsFailed = "ratingsFailed",
    ratingsNotFound = "ratingsNotFound",
    ratingsLimitReached = "ratingsLimitReached",
    ratingsUpdated = "ratingsUpdated",
    animeListUpdated = "animeListUpdated",
    /** Only in logs of older versions */
    animeListUpToDate = "animeListUpToDate",
    animeListLoadedRecently = "animeListLoadedRecently",
    animeListLastLoadFailed = "animeListLastLoadFailed",
    animeListAlreadyLoading = "animeListAlreadyLoading",
    animeListFailed = "animeListFailed",
    animeListIsOff = "animeListIsOff",
    stopped = "stopped",
    unexpectedError = "unexpectedError",
}
registerEnumType(TaskLogCode, { name: "TaskLogCode" });

/** Values for the placeholders in the text that the admin shows for each code */
interface TaskLogValues {
    libraryScanned: { library: string; files: number; added: number; changed: number; removed: number };
    libraryScanFailed: { library: string; error: string };
    libraryScanStopped: { library: string };
    libraryAlreadyScanning: { library: string };
    allLibrariesAlreadyScanning: Record<string, never>;
    noLibraries: Record<string, never>;
    fileAdded: { path: string };
    fileChanged: { path: string };
    fileRemoved: { path: string };
    fileNotProcessed: { path: string; problem: string };
    metadataLoaded: { title: string };
    metadataNotFound: { title: string };
    metadataFailed: { title: string; error: string };
    storingImagesIsOff: Record<string, never>;
    imageDeleted: { file: string };
    imagesChecked: { checked: number; deleted: number };
    ratingsKeyMissing: Record<string, never>;
    ratingsKeyRejected: { provider: string };
    ratingsFailed: { provider: string; error: string };
    ratingsNotFound: { title: string };
    ratingsLimitReached: { provider: string; waiting: number };
    ratingsUpdated: { updated: number; notFound: number; withoutImdbId: number };
    animeListUpdated: { names: number };
    animeListUpToDate: Record<string, never>;
    animeListLoadedRecently: { loadedAt: string; nextUpdateAt: string };
    animeListLastLoadFailed: { nextUpdateAt: string };
    animeListAlreadyLoading: Record<string, never>;
    animeListFailed: { error: string };
    animeListIsOff: Record<string, never>;
    stopped: Record<string, never>;
    unexpectedError: { error: string };
}

export type WriteTaskLog = <Code extends keyof TaskLogValues>(code: Code, values: TaskLogValues[Code]) => void;

export interface TaskRunContext {
    log: WriteTaskLog;
    /** Writes to the log why the task cannot or need not do its work. The run then counts as skipped instead of successful. */
    skip: WriteTaskLog;
    /** Aborted when a user stops the task. The task then throws, after it has finished what it cannot leave half done. */
    signal: AbortSignal;
    /** Missing if the run is not saved */
    runId?: string;
}

export interface StoredTaskLogEntry {
    createdAt: string;
    level: TaskLogLevel;
    code: TaskLogCode;
    values: Record<string, string | number>;
}

const levels: Partial<Record<TaskLogCode, TaskLogLevel>> = {
    libraryScanFailed: TaskLogLevel.error,
    libraryScanStopped: TaskLogLevel.warning,
    libraryAlreadyScanning: TaskLogLevel.warning,
    fileNotProcessed: TaskLogLevel.warning,
    metadataNotFound: TaskLogLevel.warning,
    metadataFailed: TaskLogLevel.error,
    ratingsKeyRejected: TaskLogLevel.error,
    ratingsFailed: TaskLogLevel.error,
    animeListFailed: TaskLogLevel.warning,
    animeListLastLoadFailed: TaskLogLevel.warning,
    unexpectedError: TaskLogLevel.error,
};

const summaryCodes = [
    TaskLogCode.libraryScanned,
    TaskLogCode.imagesChecked,
    TaskLogCode.ratingsLimitReached,
    TaskLogCode.ratingsUpdated,
    TaskLogCode.stopped,
];

/** Collects what happens during a run. The first scan of a large library would have thousands of entries, so their number is limited. */
export class TaskLog {
    readonly entries: StoredTaskLogEntry[] = [];
    omittedEntryCount = 0;
    problemCount = 0;
    skipReason: StoredTaskLogEntry | null = null;

    constructor(private readonly maxEntries = 1000) {}

    readonly write: WriteTaskLog = (code, values) => {
        this.add(createEntry(code, values));
    };

    readonly skip: WriteTaskLog = (code, values) => {
        this.skipReason = createEntry(code, values);
        this.add(this.skipReason);
    };

    private add(entry: StoredTaskLogEntry): void {
        const { level, code } = entry;
        if (level !== TaskLogLevel.info) {
            this.problemCount++;
        }
        if (this.entries.length >= this.maxEntries && !summaryCodes.includes(code)) {
            this.omittedEntryCount++;
            return;
        }
        this.entries.push(entry);
    }
}

function createEntry<Code extends keyof TaskLogValues>(code: Code, values: TaskLogValues[Code]): StoredTaskLogEntry {
    return { createdAt: new Date().toISOString(), level: levels[TaskLogCode[code]] ?? TaskLogLevel.info, code: TaskLogCode[code], values };
}
