import type { BlobStorageBackendService } from "@dextinity/cms-api";
import type { EntityManager } from "@mikro-orm/postgresql";
import type { Config } from "@src/config/config";
import type { SettingsService } from "@src/settings/settings.service";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MetadataProvider } from "./metadata/metadata-provider";
import { TitleImageStorageService } from "./title-image-storage.service";

describe("TitleImageStorageService", () => {
    let files: Set<string>;
    let settings: { storeImages: boolean };
    let service: TitleImageStorageService;
    const fetchImage = vi.fn<typeof fetch>();

    beforeEach(() => {
        files = new Set();
        settings = { storeImages: true };
        fetchImage.mockReset().mockImplementation(async () => new Response("image", { headers: { "content-type": "image/jpeg" } }));
        vi.stubGlobal("fetch", fetchImage);

        const blobStorage = {
            folderExists: async () => true,
            fileExists: async (_folder: string, file: string) => files.has(file),
            createFile: async (_folder: string, file: string) => files.add(file),
            listFiles: async () => [...files],
            removeFile: async (_folder: string, file: string) => files.delete(file),
            getBackendFilePathPrefix: () => "local:///",
        } as unknown as BlobStorageBackendService;

        service = new TitleImageStorageService(
            { blob: { storageDirectoryPrefix: "test" } } as Config,
            blobStorage,
            { fork: () => ({ findAll: async () => [{ posterPath: "/poster.jpg", backdropPath: null }] }) } as unknown as EntityManager,
            { getImageUrl: (path: string, _type: string, width: number) => `https://images.example.com/${width}${path}` } as MetadataProvider,
            { get: async () => settings } as unknown as SettingsService,
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("stores the original only once", async () => {
        const urls = await Promise.all([service.getImageUrl("/poster.jpg", "poster", 320), service.getImageUrl("/poster.jpg", "poster", 640)]);
        urls.push(await service.getImageUrl("/poster.jpg", "poster", 320));

        expect(new Set(urls)).toEqual(new Set(["local:///test-title-images/poster.jpg"]));
        expect(fetchImage).toHaveBeenCalledOnce();
        expect(fetchImage.mock.calls[0][0]).toBe("https://images.example.com/Infinity/poster.jpg");
    });

    it("uses the metadata provider if the image cannot be stored", async () => {
        fetchImage.mockImplementation(async () => new Response("not found", { status: 404 }));

        expect(await service.getImageUrl("/poster.jpg", "poster", 320)).toBe("https://images.example.com/320/poster.jpg");
        expect(files.size).toBe(0);
    });

    it("stores nothing if this is turned off", async () => {
        settings.storeImages = false;

        expect(await service.getImageUrl("/poster.jpg", "poster", 320)).toBe("https://images.example.com/320/poster.jpg");
        expect(fetchImage).not.toHaveBeenCalled();
    });

    it("removes only images that no title uses", async () => {
        files = new Set(["poster.jpg", "unused.jpg"]);

        await service.removeUnused({ log: () => undefined, signal: new AbortController().signal });

        expect([...files]).toEqual(["poster.jpg"]);
    });

    it("removes all images if storing them is turned off", async () => {
        files = new Set(["poster.jpg"]);
        settings.storeImages = false;

        await service.removeUnused({ log: () => undefined, signal: new AbortController().signal });

        expect(files.size).toBe(0);
    });
});
