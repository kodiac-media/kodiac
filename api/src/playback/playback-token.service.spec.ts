import type { Config } from "@src/config/config";
import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";

import { type PlaybackTokenContent, PlaybackTokenService } from "./playback-token.service";

const createService = (token = "test-token-with-enough-characters") => new PlaybackTokenService({ mediaService: { url: "", token } } as Config);

const content: PlaybackTokenContent = {
    session: "0b0f4b1e-7c39-4f0c-9d57-0f6f3f1f8f0a",
    expiresAt: 1_800_000_000,
    path: "movies/Amélie (2001).mkv",
    hls: {
        videoIndex: 0,
        videoCodec: "hevc",
        videoConversion: { maxHeight: 720, quality: "high", device: "cpu", maxConversions: 3 },
        audio: { index: 2, mode: "stereo" },
    },
    viewerId: "default",
    fileId: "file",
};

describe("PlaybackTokenService", () => {
    it("opens its own tokens", () => {
        const service = createService();

        expect(service.open(service.seal(content))).toEqual(content);
    });

    it("uses the same format as the media service", () => {
        // Also used in `token.rs` of the media service, so that both sides stay compatible
        const token = readFileSync(`${__dirname}/../../../media/tests/playback-token.txt`, "utf8").trim();

        const { viewerId: _viewerId, fileId: _fileId, ...claims } = content;
        expect(createService().open(token)).toEqual(claims);
    });

    it("hides the path", () => {
        expect(Buffer.from(createService().seal(content), "base64url").includes("movies")).toBe(false);
    });

    it("rejects forged tokens", () => {
        const service = createService();
        const token = service.seal(content);
        const forged = Buffer.from(token, "base64url");
        forged[40] ^= 1;

        expect(service.open(forged.toString("base64url"))).toBeNull();
        expect(service.open("")).toBeNull();
        expect(service.open("invalid")).toBeNull();
        expect(createService("another-token-with-enough-characters").open(token)).toBeNull();
    });
});
