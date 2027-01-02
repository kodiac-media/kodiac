import { registerEnumType } from "@nestjs/graphql";

export enum TaskName {
    scanLibraries = "scanLibraries",
    updateRatings = "updateRatings",
    deleteUnusedImages = "deleteUnusedImages",
    updateAnimeList = "updateAnimeList",
}
registerEnumType(TaskName, { name: "TaskName" });

export enum TaskFrequency {
    off = "off",
    interval = "interval",
    daily = "daily",
    weekly = "weekly",
}
registerEnumType(TaskFrequency, { name: "TaskFrequency" });

export enum TaskStatus {
    neverRun = "neverRun",
    running = "running",
    succeeded = "succeeded",
    failed = "failed",
    stopped = "stopped",
    interrupted = "interrupted",
}
registerEnumType(TaskStatus, {
    name: "TaskStatus",
    valuesMap: {
        stopped: { description: "A user stopped the last run" },
        interrupted: { description: "The API was stopped during the last run" },
    },
});
