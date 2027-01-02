import { BadRequestException, Body, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseIntPipe, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import { getClientInfo } from "./credentials";
import type { DeviceProfile } from "./device-profile";
import { fromJellyfinId } from "./ids";
import { JellyfinController } from "./jellyfin.guard";
import { ItemIdPipe } from "./jellyfin-items.controller";
import type { ItemsPage } from "./jellyfin-items.service";
import { JellyfinPlaybackService } from "./jellyfin-playback.service";
import { getQueryNumber, getQueryValue } from "./query";

const DEFAULT_TEST_SIZE = 100 * 1024;
/** Maximum of Jellyfin */
const MAX_TEST_SIZE = 100_000_000;
const TEST_CHUNK = Buffer.alloc(64 * 1024);

interface PlaybackInfoBody {
    MediaSourceId?: unknown;
    AudioStreamIndex?: unknown;
    EnableDirectPlay?: unknown;
    EnableDirectStream?: unknown;
    EnableTranscoding?: unknown;
    DeviceProfile?: unknown;
}

/** Says where the videos are. They always come from the media service itself. */
@JellyfinController()
export class JellyfinPlaybackController {
    constructor(private readonly playbackService: JellyfinPlaybackService) {}

    /** The apps measure the connection with it. */
    @Get("Playback/BitrateTest")
    async bitrateTest(@Req() request: Request, @Res() response: Response): Promise<void> {
        const size = getQueryNumber(request.query, "size") ?? DEFAULT_TEST_SIZE;
        if (size === 0 || size > MAX_TEST_SIZE) {
            throw new BadRequestException();
        }
        response.set({ "Content-Type": "application/octet-stream", "Content-Length": String(size), "Cache-Control": "no-store" });
        for (let rest = size; rest > 0 && !response.destroyed; rest -= TEST_CHUNK.length) {
            if (!response.write(TEST_CHUNK.subarray(0, rest))) {
                await new Promise<void>((resolve) => {
                    const done = () => {
                        response.off("drain", done).off("close", done);
                        resolve();
                    };
                    response.on("drain", done).on("close", done);
                });
            }
        }
        response.end();
    }

    @Get("Items/:itemId/PlaybackInfo")
    files(@Param("itemId", ItemIdPipe) itemId: string, @Req() request: Request): Promise<object> {
        return this.getPlaybackInfo(itemId, {}, request);
    }

    @Post("Items/:itemId/PlaybackInfo")
    @HttpCode(HttpStatus.OK)
    playbackInfo(@Param("itemId", ItemIdPipe) itemId: string, @Body() body: PlaybackInfoBody, @Req() request: Request): Promise<object> {
        return this.getPlaybackInfo(itemId, body, request);
    }

    /** Answers requests with `HEAD` as well. */
    @Get(["Videos/:itemId/stream", "Videos/:itemId/stream.:container", "Items/:itemId/File"])
    async stream(@Param("itemId", ItemIdPipe) itemId: string, @Req() request: Request, @Res() response: Response): Promise<void> {
        const sourceId = getQueryValue(request.query, "mediaSourceId");
        const fileId = sourceId === undefined ? undefined : fromJellyfinId(sourceId);
        redirect(response, fileId === null ? null : await this.playbackService.createFileUrl(itemId, fileId));
    }

    @Get("Videos/:itemId/master.m3u8")
    async playlist(@Param("itemId", ItemIdPipe) itemId: string, @Req() request: Request, @Res() response: Response): Promise<void> {
        const sessionId = getQueryValue(request.query, "playSessionId") ?? "";
        redirect(response, await this.playbackService.getPlaylistUrl(itemId, sessionId));
    }

    @Get(["Videos/:itemId/:fileId/Subtitles/:index/Stream.vtt", "Videos/:itemId/:fileId/Subtitles/:index/:start/Stream.vtt"])
    async subtitles(
        @Param("itemId", ItemIdPipe) itemId: string,
        @Param("fileId", ItemIdPipe) fileId: string,
        @Param("index", ParseIntPipe) index: number,
        @Res() response: Response,
    ): Promise<void> {
        const abortController = new AbortController();
        response.on("close", () => abortController.abort());
        const text = await this.playbackService.getSubtitles(itemId, fileId, index, abortController.signal);
        if (text === null) {
            throw new NotFoundException();
        }
        response.set({ "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "private, max-age=3600" }).send(text);
    }

    @Delete("Videos/ActiveEncodings")
    @HttpCode(HttpStatus.NO_CONTENT)
    stop(@Req() request: Request): Promise<void> {
        return this.playbackService.stop(getQueryValue(request.query, "playSessionId"));
    }

    /** Kodiac does not know them yet, but the apps ask for them. */
    @Get("MediaSegments/:itemId")
    segments(): ItemsPage {
        return { Items: [], TotalRecordCount: 0, StartIndex: 0 };
    }

    private async getPlaybackInfo(itemId: string, body: PlaybackInfoBody, request: Request): Promise<object> {
        // Older apps send the values in the query
        const sourceId = typeof body.MediaSourceId === "string" ? body.MediaSourceId : getQueryValue(request.query, "mediaSourceId");
        const audioIndex = typeof body.AudioStreamIndex === "number" ? body.AudioStreamIndex : getQueryNumber(request.query, "audioStreamIndex");
        const fileId = sourceId ? fromJellyfinId(sourceId) : undefined;
        const info =
            fileId === null
                ? null
                : await this.playbackService.getPlaybackInfo({
                      itemId,
                      fileId,
                      audioStreamIndex: audioIndex,
                      profile: toDeviceProfile(body.DeviceProfile),
                      allowDirectPlay: body.EnableDirectPlay !== false,
                      allowHls: body.EnableTranscoding !== false || body.EnableDirectStream !== false,
                      accessToken: getClientInfo(request).token ?? "",
                  });
        if (!info) {
            throw new NotFoundException();
        }
        return info;
    }
}

/** The apps follow it. The address is only valid for a while, so that it must not be stored. */
function redirect(response: Response, url: string | null): void {
    if (!url) {
        throw new NotFoundException();
    }
    response.set("Cache-Control", "no-store").redirect(HttpStatus.FOUND, url);
}

const profileLists = ["DirectPlayProfiles", "TranscodingProfiles", "ContainerProfiles", "CodecProfiles", "SubtitleProfiles"] as const;

/** Only checks the structure, because unknown values just don't match. */
function toDeviceProfile(value: unknown): DeviceProfile | undefined {
    if (typeof value !== "object" || value === null) {
        return undefined;
    }
    const profile = value as Record<string, unknown>;
    const isList = (list: unknown) =>
        list === undefined || list === null || (Array.isArray(list) && list.every((entry) => typeof entry === "object" && entry !== null));
    if (!profileLists.every((name) => isList(profile[name]))) {
        throw new BadRequestException();
    }
    return profile;
}
