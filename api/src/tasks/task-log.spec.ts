import { describe, expect, it } from "vitest";

import { TaskLog } from "./task-log";

describe("TaskLog", () => {
    it("counts warnings and errors", () => {
        const log = new TaskLog();

        log.write("fileAdded", { path: "a.mkv" });
        log.write("fileNotProcessed", { path: "b.mkv", problem: "unreadable" });
        log.write("unexpectedError", { error: "Something failed" });

        expect(log.entries.map(({ level }) => level)).toEqual(["info", "warning", "error"]);
        expect(log.problemCount).toBe(2);
    });

    it("keeps the reason why the run was skipped", () => {
        const log = new TaskLog();
        expect(log.skipReason).toBeNull();

        log.skip("noLibraries", {});

        expect(log.skipReason).toMatchObject({ code: "noLibraries", level: "info" });
        expect(log.entries).toEqual([log.skipReason]);
    });

    it("limits the entries, but keeps summaries", () => {
        const log = new TaskLog(1);

        log.write("fileAdded", { path: "a.mkv" });
        log.write("fileNotProcessed", { path: "b.mkv", problem: "unreadable" });
        log.write("libraryScanned", { library: "Movies", files: 2, added: 2, changed: 0, removed: 0 });

        expect(log.entries.map(({ code }) => code)).toEqual(["fileAdded", "libraryScanned"]);
        expect(log.omittedEntryCount).toBe(1);
        expect(log.problemCount).toBe(1);
    });
});
