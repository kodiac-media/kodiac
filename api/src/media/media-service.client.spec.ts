import type { Config } from "@src/config/config";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MediaServiceClient } from "./media-service.client";

const status = { version: "0.1.0", ffmpegVersion: "7.1", videoEncoders: [] };

describe("MediaServiceClient", () => {
    let server: Server;
    let url: string;

    beforeEach(async () => {
        server = createServer((request, response) => {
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
});
