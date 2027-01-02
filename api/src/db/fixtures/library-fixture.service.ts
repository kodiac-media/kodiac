import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";
import { Library } from "@src/library/entities/library.entity";
import { LibraryType } from "@src/library/entities/library.enums";
import { LibraryScanService } from "@src/library/scan/library-scan.service";
import { MediaServiceClient } from "@src/media/media-service.client";
import type { WriteTaskLog } from "@src/tasks/task-log";

import { findLibraries } from "./find-libraries";

type LibraryFixture = Pick<Library, "name" | "type" | "folders">;

@Injectable()
export class LibraryFixtureService {
    private readonly logger = new Logger(LibraryFixtureService.name);

    constructor(
        private readonly entityManager: EntityManager,
        private readonly libraryScanService: LibraryScanService,
        private readonly mediaServiceClient: MediaServiceClient,
    ) {}

    /** Returns a library for each type that has a folder in the media root. Throws if the media service is not running. */
    async find(): Promise<LibraryFixture[]> {
        const folders = await this.mediaServiceClient.listFolders("");
        const libraries = findLibraries(folders);
        for (const type of Object.values(LibraryType).filter((type) => !libraries.some((library) => library.type === type))) {
            this.logger.warn(`No folder found for the library type "${type}". Folders in the media root: ${folders.join(", ") || "none"}`);
        }
        return libraries;
    }

    async create(libraries: LibraryFixture[]): Promise<void> {
        for (const library of libraries) {
            this.entityManager.create(Library, library);
        }
        await this.entityManager.flush();
        const log: WriteTaskLog = (code, params) => this.logger.log(`${code} ${JSON.stringify(params)}`);
        await this.libraryScanService.scanAll({
            log,
            skip: log,
            signal: new AbortController().signal,
        });
    }
}
