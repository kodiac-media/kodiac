import type { EntityManager } from "@mikro-orm/postgresql";
import { describe, expect, it, vi } from "vitest";

import { LibraryScanStatus } from "./entities/library.enums";
import type { MediaFileAssignmentService } from "./media-file-assignment.service";
import type { MetadataProvider } from "./metadata/metadata-provider";
import type { TitleMetadataService } from "./metadata/title-metadata.service";
import type { LibraryScanService } from "./scan/library-scan.service";
import { TitleAssignmentService } from "./title-assignment.service";

const createFile = (isAssignedManually: boolean) => ({ isAssignedManually, modifiedAtMs: 1 });

function createService({ files, scanStatus = LibraryScanStatus.idle }: { files: ReturnType<typeof createFile>[]; scanStatus?: LibraryScanStatus }) {
    const library = { id: "library", scanStatus };
    const em = { findOneOrFail: async () => ({ library: { $: library }, files }), nativeUpdate: vi.fn(), flush: vi.fn() };
    const removeMatch = vi.fn();
    const start = vi.fn();
    const service = new TitleAssignmentService(
        { fork: () => em } as unknown as EntityManager,
        { start } as unknown as LibraryScanService,
        {} as MediaFileAssignmentService,
        {} as MetadataProvider,
        { removeMatch } as unknown as TitleMetadataService,
    );
    return { service, removeMatch, start };
}

describe("TitleAssignmentService.reset", () => {
    it("lets the scan assign the only file again", async () => {
        const file = createFile(true);
        const { service, removeMatch, start } = createService({ files: [file] });
        await service.reset("title");
        expect(file).toEqual({ isAssignedManually: false, modifiedAtMs: 0 });
        expect(removeMatch).toHaveBeenCalledWith("title");
        expect(start).toHaveBeenCalledOnce();
    });

    it("keeps the manual assignments of several files", async () => {
        const files = [createFile(true), createFile(false)];
        await createService({ files }).service.reset("title");
        expect(files).toEqual([createFile(true), createFile(false)]);
    });

    it("changes nothing during a scan", async () => {
        const file = createFile(true);
        const { service, removeMatch, start } = createService({ files: [file], scanStatus: LibraryScanStatus.running });
        await expect(service.reset("title")).rejects.toThrow("The library is being scanned");
        expect(file).toEqual(createFile(true));
        expect(removeMatch).not.toHaveBeenCalled();
        expect(start).not.toHaveBeenCalled();
    });
});
