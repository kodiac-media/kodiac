import { BlobStorageBackendService } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { SettingsService } from "@src/settings/settings.service";
import type { TaskRunContext } from "@src/tasks/task-log";
import { basename } from "path";

import { Title } from "./entities/title.entity";
import { MetadataProvider } from "./metadata/metadata-provider";

const TIMEOUT_MS = 30_000;

/** Keeps the original images of titles in the blob storage, so that they don't have to be loaded from the metadata provider each time. */
@Injectable()
export class TitleImageStorageService {
    private readonly logger = new Logger(TitleImageStorageService.name);
    private readonly directory: string;
    private readonly downloads = new Map<string, Promise<void>>();

    constructor(
        @Inject(CONFIG) config: Config,
        private readonly blobStorage: BlobStorageBackendService,
        private readonly entityManager: EntityManager,
        private readonly metadataProvider: MetadataProvider,
        private readonly settingsService: SettingsService,
    ) {
        this.directory = `${config.blob.storageDirectoryPrefix}-title-images`;
    }

    /** Returns the URL for imgproxy. Stores the image first if it is missing. */
    async getImageUrl(path: string, type: "poster" | "backdrop", width: number): Promise<string> {
        const { storeImages } = await this.settingsService.get();
        if (storeImages) {
            const file = basename(path);
            try {
                await this.store(file, this.metadataProvider.getImageUrl(path, type, Infinity));
                return `${this.blobStorage.getBackendFilePathPrefix()}${this.directory}/${file}`;
            } catch (error) {
                this.logger.error(`Cannot store the ${type} ${path}`, error);
            }
        }
        return this.metadataProvider.getImageUrl(path, type, width);
    }

    /** Removes images that no title uses. If storing is turned off, no image is used. */
    async removeUnused({ log, signal }: TaskRunContext): Promise<void> {
        // Listed before the titles are loaded, so that images of titles added in the meantime are kept
        const files = (await this.blobStorage.folderExists(this.directory)) ? await this.blobStorage.listFiles(this.directory) : [];
        const { storeImages } = await this.settingsService.get();
        if (!storeImages) {
            log("storingImagesIsOff", {});
        }
        const usedFiles = storeImages ? await this.getUsedFiles() : new Set<string>();
        const unusedFiles = files.filter((file) => !usedFiles.has(file));
        for (const file of unusedFiles) {
            signal.throwIfAborted();
            await this.blobStorage.removeFile(this.directory, file);
            log("imageDeleted", { file });
        }
        log("imagesChecked", { checked: files.length, deleted: unusedFiles.length });
    }

    private async getUsedFiles(): Promise<Set<string>> {
        const titles = await this.entityManager.fork().findAll(Title, { fields: ["posterPath", "backdropPath"] });
        const paths = titles.flatMap(({ posterPath, backdropPath }) => [posterPath, backdropPath]);
        return new Set(paths.filter((path) => path != null).map((path) => basename(path)));
    }

    private async store(file: string, url: string): Promise<void> {
        // Checked first, because the file already exists while it is being written
        let download = this.downloads.get(file);
        if (!download) {
            download = this.downloadIfMissing(file, url).finally(() => this.downloads.delete(file));
            this.downloads.set(file, download);
        }
        await download;
    }

    private async downloadIfMissing(file: string, url: string): Promise<void> {
        if (await this.blobStorage.fileExists(this.directory, file)) {
            return;
        }

        const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !contentType.startsWith("image/")) {
            throw new Error(`The metadata provider responded with ${response.status} and the type "${contentType}"`);
        }
        await this.save(file, Buffer.from(await response.arrayBuffer()), contentType);
    }

    async save(file: string, image: Buffer, contentType: string): Promise<void> {
        if (!(await this.blobStorage.folderExists(this.directory))) {
            await this.blobStorage.createFolder(this.directory);
        }
        try {
            await this.blobStorage.createFile(this.directory, file, image, { size: image.length, contentType });
        } catch (error) {
            // Otherwise an incomplete file would be used from now on
            await this.blobStorage.removeFile(this.directory, file).catch(() => undefined);
            throw error;
        }
    }
}
