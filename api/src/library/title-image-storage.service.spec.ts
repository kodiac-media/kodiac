import { type BlobStorageBackendService, ImgproxyService } from "@dextinity/cms-api";
import type { EntityManager } from "@mikro-orm/postgresql";
import type { Config } from "@src/config/config";
import { HeaderContentBlock } from "@src/headers/blocks/header-content.block";
import { Header } from "@src/headers/entities/header.entity";
import type { SettingsService } from "@src/settings/settings.service";
import { basename } from "path";
import { Readable } from "stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Episode } from "./entities/episode.entity";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";
import { TitleTranslation } from "./entities/title-translation.entity";
import type { MetadataProvider } from "./metadata/metadata-provider";
import { TitleImageStorageService } from "./title-image-storage.service";

describe("TitleImageStorageService", () => {
    let files: Set<string>;
    let settings: { storeImages: boolean };
    let service: TitleImageStorageService;
    let uploadedPath: string | null;
    let headerLogoPath: string | undefined;
    let lastModified: Date | undefined;
    const fetchImage = vi.fn<typeof fetch>();

    beforeEach(() => {
        files = new Set();
        uploadedPath = null;
        headerLogoPath = undefined;
        lastModified = undefined;
        settings = { storeImages: true };
        fetchImage.mockReset().mockImplementation(async (url) => new Response(String(url), { headers: { "content-type": "image/jpeg" } }));
        vi.stubGlobal("fetch", fetchImage);

        const getUsedImages = () =>
            new Map<unknown, object[]>([
                [Title, [{ posterPath: "/poster.jpg", backdropPath: uploadedPath }]],
                [Season, [{ posterPath: "/season.jpg" }]],
                [Episode, [{ stillPath: "/still.jpg" }]],
                [
                    TitleTranslation,
                    [
                        { logoPath: "/logo.png", thumbnailPath: "/thumbnail.jpg" },
                        { logoPath: null, thumbnailPath: null },
                    ],
                ],
                [
                    Header,
                    [
                        {
                            content: HeaderContentBlock.blockDataFactory({
                                overlaysImage: false,
                                blocks: { blocks: [{ key: "logo", visible: false, type: "logo", props: { imagePath: headerLogoPath } }] },
                            }),
                        },
                    ],
                ],
            ]);
        const blobStorage = {
            folderExists: async () => true,
            fileExists: async (_folder: string, file: string) => files.has(file),
            createFile: async (_folder: string, file: string) => files.add(file),
            getFile: async (_folder: string, file: string) => Readable.from([`stored ${file}`]),
            getFileMetaData: async () => ({ contentType: "image/png", lastModified }),
            listFiles: async () => [...files],
            removeFile: async (_folder: string, file: string) => files.delete(file),
            getBackendFilePathPrefix: () => "local:///",
        } as unknown as BlobStorageBackendService;

        service = new TitleImageStorageService(
            { blob: { storageDirectoryPrefix: "test" } } as Config,
            blobStorage,
            {
                fork: () => ({
                    findAll: async (entity: unknown) => getUsedImages().get(entity),
                }),
            } as unknown as EntityManager,
            new ImgproxyService({ url: "http://imgproxy", key: "00", salt: "00", quality: 80 } as ConstructorParameters<typeof ImgproxyService>[0]),
            { getImageUrl: (path: string, _type: string, width: number) => `https://images.example.com/${width}${path}` } as MetadataProvider,
            { get: async () => settings } as unknown as SettingsService,
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    const getText = async ({ stream }: { stream: Readable }) => (await stream.toArray()).join("");
    const getImage = (width = 320) => service.getImage("/poster.jpg", "poster", width, "avif");

    it("shows the image of the metadata provider until its own is stored", async () => {
        const images = await Promise.all([getImage(), getImage()]);
        expect(await Promise.all(images.map(getText))).toEqual([
            "https://images.example.com/320/poster.jpg",
            "https://images.example.com/320/poster.jpg",
        ]);

        await vi.waitFor(() => expect([...files].sort()).toEqual(["poster.jpg", "poster.jpg@320.avif"]));
        fetchImage.mockClear();
        await vi.waitFor(async () => expect(await getImage()).toMatchObject({ contentType: "image/avif" }));
        expect(await getText(await getImage())).toBe("stored poster.jpg@320.avif");
    });

    it("loads the original only once for several sizes", async () => {
        await Promise.all([getImage(320), getImage(640), getImage(1200)]);

        await vi.waitFor(() => expect(files.size).toBe(4));
        expect(fetchImage.mock.calls.filter(([url]) => url === "https://images.example.com/Infinity/poster.jpg")).toHaveLength(1);
    });

    it("scales the stored original if the metadata provider cannot be reached", async () => {
        files.add("poster.jpg");
        fetchImage.mockImplementation(async (url) => {
            if (String(url).startsWith("https://images")) {
                throw new Error("offline");
            }
            return new Response("scaled", { headers: { "content-type": "image/avif" } });
        });

        expect(await getText(await getImage())).toBe("stored poster.jpg@320.avif");
    });

    it("fails if there is neither a stored image nor one from the metadata provider", async () => {
        fetchImage.mockImplementation(async () => new Response("not found", { status: 404 }));

        await expect(getImage()).rejects.toThrow("404");
        expect(files.size).toBe(0);
    });

    it("stores nothing if this is turned off", async () => {
        settings.storeImages = false;

        expect(await getText(await getImage())).toBe("https://images.example.com/320/poster.jpg");
        expect(fetchImage).toHaveBeenCalledOnce();
    });

    it("shows an uploaded image immediately, also if storing images is turned off", async () => {
        settings.storeImages = false;
        uploadedPath = await service.storeUploaded(Buffer.from("image"), { extension: "png", contentType: "image/png" });

        expect(await service.getImage(uploadedPath, "backdrop", 1200, "avif")).toMatchObject({ contentType: "image/png", isTemporary: true });
        await vi.waitFor(() => expect(files.size).toBe(2));
        expect(fetchImage).toHaveBeenCalledOnce();
    });

    it("keeps uploaded images if storing images is turned off", async () => {
        settings.storeImages = false;
        uploadedPath = await service.storeUploaded(Buffer.from("image"), { extension: "png", contentType: "image/png" });
        await service.storeUploaded(Buffer.from("image"), { extension: "png", contentType: "image/png" });
        files.add("poster.jpg");

        await service.removeUnused({ log: () => undefined, skip: () => undefined, signal: new AbortController().signal });

        expect([...files]).toEqual([basename(uploadedPath)]);
    });

    it("keeps the logo of the header, also if its block is hidden", async () => {
        headerLogoPath = await service.storeUploaded(Buffer.from("image"), { extension: "png", contentType: "image/png" });

        await service.removeUnused({ log: () => undefined, skip: () => undefined, signal: new AbortController().signal });

        expect([...files]).toEqual([basename(headerLogoPath)]);
    });

    it("keeps an image that was just uploaded, because its block may not be saved yet", async () => {
        lastModified = new Date();
        const path = await service.storeUploaded(Buffer.from("image"), { extension: "png", contentType: "image/png" });

        await service.removeUnused({ log: () => undefined, skip: () => undefined, signal: new AbortController().signal });

        expect([...files]).toEqual([basename(path)]);
    });

    it("never delivers an uploaded SVG itself", async () => {
        fetchImage.mockImplementation(async () => new Response("scaled", { headers: { "content-type": "image/avif" } }));
        const path = await service.storeUploaded(Buffer.from("<svg/>"), { extension: "svg", contentType: "image/svg+xml" });

        expect(await service.getImage(path, "logo", 384, "avif")).toMatchObject({ contentType: "image/avif" });
    });

    it("removes only images that no title, season or episode uses", async () => {
        files = new Set(["poster.jpg", "poster.jpg@320.avif", "season.jpg", "still.jpg", "thumbnail.jpg", "unused.jpg", "unused.jpg@320.avif"]);

        await service.removeUnused({ log: () => undefined, skip: () => undefined, signal: new AbortController().signal });

        expect([...files]).toEqual(["poster.jpg", "poster.jpg@320.avif", "season.jpg", "still.jpg", "thumbnail.jpg"]);
    });

    it("removes all images if storing them is turned off", async () => {
        files = new Set(["poster.jpg"]);
        settings.storeImages = false;

        await service.removeUnused({ log: () => undefined, skip: () => undefined, signal: new AbortController().signal });

        expect(files.size).toBe(0);
    });
});
