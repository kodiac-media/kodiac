import { registerEnumType } from "@nestjs/graphql";

export enum TaskName {
    scanLibraries = "scanLibraries",
    deleteUnusedImages = "deleteUnusedImages",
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
    interrupted = "interrupted",
}
registerEnumType(TaskStatus, {
    name: "TaskStatus",
    valuesMap: { interrupted: { description: "The API was stopped during the last run" } },
});
