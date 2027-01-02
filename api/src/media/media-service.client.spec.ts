import type { Config } from "@src/config/config";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MediaServiceClient, MediaServiceError } from "./media-service.client";

const status = { version: "0.1.0", ffmpegVersion: "7.1", videoEncoders: [], gpus: [] };

describe("MediaServiceClient", () => {
    let server: Server;
    let url: string;

    beforeEach(async () => {
        server = createServer((request, response) => {
            if (request.url === "/internal/folders?path=missing") {
                response.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ message: "Not found" }));
                return;
            }
            if (request.url === "/internal/folders?path=unknown-route") {
                response.writeHead(404).end();
                return;
            }
            if (request.url !== "/internal/status" || request.headers.authorization !== "Bearer valid") {
                response.writeHead(401).end();
                return;
            }
            response.end(JSON.stringify(status));
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterEach(() => {
        server.close();
    });

    const createClient = (token: string) => new MediaServiceClient({ mediaService: { url, token } } as Config);

    it("loads the status", async () => {
        await expect(createClient("valid").getStatus()).resolves.toEqual(status);
    });

    it("throws when the media service rejects the token", async () => {
        await expect(createClient("invalid").getStatus()).rejects.toThrow("401");
    });

    it("passes on the status of errors", async () => {
        await expect(createClient("valid").listFolders("missing")).rejects.toMatchObject({ status: 404 });
    });

    it("throws without a status when the media service does not know the endpoint", async () => {
        const error = await createClient("valid")
            .listFolders("unknown-route")
            .catch((error: unknown) => error);

        expect(error).toBeInstanceOf(MediaServiceError);
        expect(error).toMatchObject({ status: undefined });
    });

    it("throws without a status when the media service cannot be reached", async () => {
        const client = new MediaServiceClient({ mediaService: { url: "http://127.0.0.1:1", token: "valid" } } as Config);

        const error = await client.getStatus().catch((error: unknown) => error);

        expect(error).toBeInstanceOf(MediaServiceError);
        expect(error).toMatchObject({ status: undefined });
    });
});
