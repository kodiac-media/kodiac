import { BlobStorageBackendService, Extension, ImgproxyService, ResizingType } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { getHeaderImagePaths } from "@src/headers/blocks/header-content.block";
import { Header } from "@src/headers/entities/header.entity";
import { SettingsService } from "@src/settings/settings.service";
import type { TaskRunContext } from "@src/tasks/task-log";
import { basename, extname } from "path";
import { Readable } from "stream";

import { Episode } from "./entities/episode.entity";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";
import { TitleTranslation } from "./entities/title-translation.entity";
import { type ImageType, MetadataProvider } from "./metadata/metadata-provider";
import { createUploadedImagePath, isUploadedImage } from "./uploaded-image";

const TIMEOUT_MS = 30_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const CONNECT_TIMEOUT_MS = 5_000;
// Scaling needs a lot of CPU, which other requests need too
const MAX_PARALLEL_JOBS = 2;
// Between the name of the original and the width in the name of a scaled image
const WIDTH_SEPARATOR = "@";
const contentTypes = ["image/avif", "image/jpeg", "image/png", "image/webp"];

export type TitleImageFormat = "avif" | "webp";

export interface TitleImageContent {
    contentType: string;
    stream: Readable;
    /** Shown until the scaled image is stored */
    isTemporary?: boolean;
}

/**
 * Keeps the images of titles, seasons, episodes and the header in the blob storage, as original and in every requested size. Until a size is stored, the image comes
 * from the metadata provider, because scaling takes seconds.
 */
@Injectable()
export class TitleImageStorageService {
    private readonly logger = new Logger(TitleImageStorageService.name);
    private readonly directory: string;
    /** Files that are being written or wait for it */
    private readonly pendingFiles = new Map<string, Promise<void>>();
    private readonly waitingJobs: (() => void)[] = [];
    private runningJobs = 0;

    constructor(
        @Inject(CONFIG) config: Config,
        private readonly blobStorage: BlobStorageBackendService,
        private readonly entityManager: EntityManager,
        private readonly imgproxyService: ImgproxyService,
        private readonly metadataProvider: MetadataProvider,
        private readonly settingsService: SettingsService,
    ) {
        this.directory = `${config.blob.storageDirectoryPrefix}-title-images`;
    }

    async getImage(path: string, type: ImageType, width: number, format: TitleImageFormat): Promise<TitleImageContent> {
        const { storeImages } = await this.settingsService.get();
        if (!storeImages && !isUploadedImage(path)) {
            return this.loadFromProvider(path, type, width);
        }

        const original = basename(path);
        const file = `${original}${WIDTH_SEPARATOR}${width}.${format}`;
        const store = () => this.storeOnce(file, () => this.storeScaled(file, { path, type, width, format }));
        // Checked first, because the file already exists while it is being written
        if (!this.pendingFiles.has(file) && (await this.blobStorage.fileExists(this.directory, file))) {
            return this.readStored(file, format);
        }
        // An SVG can contain scripts, so browsers only get the scaled image
        if (isUploadedImage(path) && extname(path) === ".svg") {
            await store();
            return this.readStored(file, format);
        }

        try {
            const image = isUploadedImage(path) ? await this.readUploaded(original) : await this.loadFromProvider(path, type, width);
            store().catch((error) => this.logger.error(`Cannot store ${file}`, error));
            return image;
        } catch (error) {
            if (!(await this.blobStorage.fileExists(this.directory, original))) {
                throw error;
            }
            await store();
            return this.readStored(file, format);
        }
    }

    async loadFromProvider(path: string, type: ImageType, width: number): Promise<TitleImageContent> {
        // Only limits the time until the response starts, because an original can take longer on a slow connection
        const abortController = new AbortController();
        const timeout = setTimeout(() => abortController.abort(), CONNECT_TIMEOUT_MS);
        const response = await fetch(this.metadataProvider.getImageUrl(path, type, width), { signal: abortController.signal }).finally(() =>
            clearTimeout(timeout),
        );
        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !response.body || !contentTypes.includes(contentType)) {
            await response.body?.cancel();
            throw new Error(`The metadata provider responded with ${response.status} and the type "${contentType}" for ${path}`);
        }
        return { contentType, stream: Readable.fromWeb(response.body) };
    }

    /** Returns the path under which the image can be used. */
    async storeUploaded(image: Buffer, { extension, contentType }: { extension: string; contentType: string }): Promise<string> {
        const path = createUploadedImagePath(extension);
        await this.write(basename(path), image, contentType);
        return path;
    }

    /** Removes images that nothing uses. If storing is turned off, only uploaded images are used. */
    async removeUnused({ log, signal }: TaskRunContext): Promise<void> {
        // Listed before the titles are loaded, so that images of titles added in the meantime are kept
        const files = (await this.blobStorage.folderExists(this.directory)) ? await this.blobStorage.listFiles(this.directory) : [];
        const { storeImages } = await this.settingsService.get();
        if (!storeImages) {
            log("storingImagesIsOff", {});
        }
        const usedFiles = await this.getUsedFiles();
        const isUsed = (original: string) => usedFiles.has(original) && (storeImages || isUploadedImage(original));
        const unusedFiles = files.filter((file) => !isUsed(file.split(WIDTH_SEPARATOR)[0]));
        let deleted = 0;
        for (const file of unusedFiles) {
            signal.throwIfAborted();
            if (isUploadedImage(file) && (await this.isRecent(file))) {
                continue;
            }
            await this.blobStorage.removeFile(this.directory, file);
            deleted++;
            log("imageDeleted", { file });
        }
        log("imagesChecked", { checked: files.length, deleted });
    }

    /** The image of a block is uploaded before the block is saved. */
    private async isRecent(file: string): Promise<boolean> {
        const { lastModified } = await this.blobStorage.getFileMetaData(this.directory, file);
        return lastModified !== undefined && Date.now() - lastModified.getTime() < DAY_MS;
    }

    /** Returns the names of the originals. */
    private async getUsedFiles(): Promise<Set<string>> {
        const em = this.entityManager.fork();
        const titles = await em.findAll(Title, { fields: ["posterPath", "backdropPath"] });
        const episodes = await em.findAll(Episode, { fields: ["stillPath"] });
        const seasons = await em.findAll(Season, { fields: ["posterPath"] });
        const translations = await em.findAll(TitleTranslation, { fields: ["logoPath", "thumbnailPath"] });
        const headers = await em.findAll(Header, { fields: ["content"] });
        const paths = [
            ...titles.flatMap(({ posterPath, backdropPath }) => [posterPath, backdropPath]),
            ...episodes.map(({ stillPath }) => stillPath),
            ...seasons.map(({ posterPath }) => posterPath),
            ...translations.flatMap(({ logoPath, thumbnailPath }) => [logoPath, thumbnailPath]),
            ...headers.flatMap(({ content }) => getHeaderImagePaths(content)),
        ];
        return new Set(paths.filter((path) => path != null).map((path) => basename(path)));
    }

    private async readStored(file: string, format: TitleImageFormat): Promise<TitleImageContent> {
        return { contentType: `image/${format}`, stream: await this.blobStorage.getFile(this.directory, file) };
    }

    private async readUploaded(file: string): Promise<TitleImageContent> {
        const { contentType } = await this.blobStorage.getFileMetaData(this.directory, file);
        return { contentType, stream: await this.blobStorage.getFile(this.directory, file), isTemporary: true };
    }

    private async storeScaled(
        file: string,
        { path, type, width, format }: { path: string; type: ImageType; width: number; format: TitleImageFormat },
    ): Promise<void> {
        const original = basename(path);
        await this.storeOnce(original, () => this.storeOriginal(original, this.metadataProvider.getImageUrl(path, type, Infinity)));

        await this.runJob(async () => {
            const imgproxyPath = this.imgproxyService
                .builder()
                .resize(ResizingType.FIT, width)
                // Without it, imgproxy compresses AVIF much more
                .quality()
                // Supported by imgproxy, but missing in the enum
                .format(format as Extension)
                .generateUrl(`${this.blobStorage.getBackendFilePathPrefix()}${this.directory}/${original}`);
            await this.download(file, this.imgproxyService.getSignedUrl(imgproxyPath));
        });
    }

    private async storeOriginal(file: string, url: string): Promise<void> {
        if (!(await this.blobStorage.fileExists(this.directory, file))) {
            await this.runJob(() => this.download(file, url));
        }
    }

    private storeOnce(file: string, store: () => Promise<void>): Promise<void> {
        let pending = this.pendingFiles.get(file);
        if (!pending) {
            pending = store().finally(() => this.pendingFiles.delete(file));
            this.pendingFiles.set(file, pending);
        }
        return pending;
    }

    private async runJob(job: () => Promise<void>): Promise<void> {
        if (this.runningJobs >= MAX_PARALLEL_JOBS) {
            // The finished job passes its place on
            await new Promise<void>((resolve) => this.waitingJobs.push(resolve));
        } else {
            this.runningJobs++;
        }
        try {
            await job();
        } finally {
            const next = this.waitingJobs.shift();
            if (next) {
                next();
            } else {
                this.runningJobs--;
            }
        }
    }

    private async download(file: string, url: string): Promise<void> {
        const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !contentTypes.includes(contentType)) {
            throw new Error(`Loading ${file} failed with ${response.status} and the type "${contentType}"`);
        }
        await this.write(file, Buffer.from(await response.arrayBuffer()), contentType);
    }

    private async write(file: string, image: Buffer, contentType: string): Promise<void> {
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
