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
    libraryAlreadyScanning = "libraryAlreadyScanning",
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
    unexpectedError = "unexpectedError",
}
registerEnumType(TaskLogCode, { name: "TaskLogCode" });

/** Values for the placeholders in the text that the admin shows for each code */
interface TaskLogValues {
    libraryScanned: { library: string; files: number; added: number; changed: number; removed: number };
    libraryScanFailed: { library: string; error: string };
    libraryAlreadyScanning: { library: string };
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
    unexpectedError: { error: string };
}

export type WriteTaskLog = <Code extends keyof TaskLogValues>(code: Code, values: TaskLogValues[Code]) => void;

export interface StoredTaskLogEntry {
    createdAt: string;
    level: TaskLogLevel;
    code: TaskLogCode;
    values: Record<string, string | number>;
}

const levels: Partial<Record<TaskLogCode, TaskLogLevel>> = {
    libraryScanFailed: TaskLogLevel.error,
    libraryAlreadyScanning: TaskLogLevel.warning,
    fileNotProcessed: TaskLogLevel.warning,
    metadataNotFound: TaskLogLevel.warning,
    metadataFailed: TaskLogLevel.error,
    unexpectedError: TaskLogLevel.error,
};

const summaryCodes = [TaskLogCode.libraryScanned, TaskLogCode.imagesChecked];

/** Collects what happens during a run. The first scan of a large library would have thousands of entries, so their number is limited. */
export class TaskLog {
    readonly entries: StoredTaskLogEntry[] = [];
    omittedEntryCount = 0;
    problemCount = 0;

    constructor(private readonly maxEntries = 1000) {}

    readonly write: WriteTaskLog = (code, values) => {
        const level = levels[TaskLogCode[code]] ?? TaskLogLevel.info;
        if (level !== TaskLogLevel.info) {
            this.problemCount++;
        }
        if (this.entries.length >= this.maxEntries && !summaryCodes.includes(TaskLogCode[code])) {
            this.omittedEntryCount++;
            return;
        }
        this.entries.push({ createdAt: new Date().toISOString(), level, code: TaskLogCode[code], values });
    };
}
