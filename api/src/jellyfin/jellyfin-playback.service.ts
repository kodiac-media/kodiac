import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { groupByEdition } from "@src/library/editions";
import { TitleType } from "@src/library/entities/library.enums";
import { MediaFile } from "@src/library/entities/media-file.entity";
import { getDefaultAudioIndex, isTrackHidden } from "@src/library/media-file-tracks";
import { MediaServiceClient } from "@src/media/media-service.client";
import { PlaybackMethod } from "@src/playback/decide-playback";
import { PlaybackService } from "@src/playback/playback.service";
import { PlaybackTokenService } from "@src/playback/playback-token.service";
import { getPlayableSubtitles } from "@src/playback/subtitles";
import { DEFAULT_VIEWER_ID } from "@src/playback/viewer-id.decorator";
import { randomUUID } from "crypto";

import { type DeviceProfile, toPlaybackDevice } from "./device-profile";
import { toJellyfinId } from "./ids";
import { getMediaSource, type MediaSource } from "./media-source";
import { getRanges, joinSubtitles } from "./subtitles";

/** The apps cannot renew a token. This is enough for a long movie with a break. */
const TOKEN_LIFETIME_SECONDS = 12 * 60 * 60;
/** Maximum of the media service */
const MAX_SUBTITLE_DURATION_MS = 10 * 60 * 1000;

interface PlaybackInfoOptions {
    itemId: string;
    fileId?: string;
    audioStreamIndex?: number;
    /** Without it, the app only wants to know the files. */
    profile?: DeviceProfile;
    allowDirectPlay: boolean;
    allowHls: boolean;
    /** Of the app. Players send no headers, so that it is part of the addresses. */
    accessToken: string;
}

@Injectable()
export class JellyfinPlaybackService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly mediaServiceClient: MediaServiceClient,
        private readonly playbackService: PlaybackService,
        private readonly tokenService: PlaybackTokenService,
    ) {}

    /** The files of a movie or an episode, the best one of the normal edition first. */
    async findMediaSources(itemId: string, accessToken: string): Promise<MediaSource[]> {
        const files = await this.findFiles(itemId);
        return files.map((file) => getMediaSource(file, { isFilePlayed: true, getUrl: getSubtitleUrl(itemId, file, accessToken) }));
    }

    /** Returns `null` if there is no such movie, episode or file. */
    async getPlaybackInfo({ itemId, fileId, ...options }: PlaybackInfoOptions): Promise<object | null> {
        const files = (await this.findFiles(itemId)).filter(({ id }) => !fileId || id === fileId);
        if (files.length === 0) {
            return null;
        }
        const { profile, accessToken } = options;
        if (!profile) {
            return { MediaSources: await this.findMediaSources(itemId, accessToken), PlaySessionId: randomUUID() };
        }
        const sources = (await Promise.all(files.map((file) => this.startFile(file, { itemId, profile, ...options })))).filter(
            (source) => source !== null,
        );
        return {
            MediaSources: sources.map(({ mediaSource }) => mediaSource),
            // Contains what is needed to stop it
            PlaySessionId: sources.find(({ token }) => token)?.token ?? randomUUID(),
            ...(sources.length === 0 ? { ErrorCode: "NoCompatibleStream" } : {}),
        };
    }

    async createFileUrl(itemId: string, fileId: string | undefined): Promise<string | null> {
        return this.playbackService.createFileUrl({
            itemId,
            fileId,
            viewerId: DEFAULT_VIEWER_ID,
            tokenLifetimeSeconds: TOKEN_LIFETIME_SECONDS,
        });
    }

    /** Returns the address of the playlist, or `null` if the session does not belong to this item. */
    async getPlaylistUrl(itemId: string, sessionId: string): Promise<string | null> {
        const content = this.tokenService.open(sessionId);
        const files = content?.hls ? await this.findFiles(itemId) : [];
        return files.some(({ id }) => id === content?.fileId) ? this.playbackService.getUrl(sessionId, "index.m3u8") : null;
    }

    /** Returns WebVTT, or `null` if the file has no such text. */
    async getSubtitles(itemId: string, fileId: string, index: number, signal: AbortSignal): Promise<string | null> {
        const file = (await this.findFiles(itemId)).find(({ id }) => id === fileId);
        if (!file?.durationMs || !getPlayableSubtitles(file).some((stream) => stream.index === index)) {
            return null;
        }
        const token = this.tokenService.seal({
            session: randomUUID(),
            expiresAt: Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS,
            path: file.path,
            hls: null,
            viewerId: DEFAULT_VIEWER_ID,
            fileId,
        });
        const parts: string[] = [];
        // One after the other, so that other viewers don't have to wait for theirs
        for (const range of getRanges(file.durationMs, MAX_SUBTITLE_DURATION_MS)) {
            parts.push(await this.mediaServiceClient.getSubtitles(token, index, range, signal));
        }
        return joinSubtitles(parts);
    }

    /** Only playbacks with a playlist need resources. */
    async stop(sessionId: unknown): Promise<void> {
        if (typeof sessionId === "string" && this.tokenService.open(sessionId)) {
            // It ends by itself as well, only later
            await this.mediaServiceClient.stopPlayback(sessionId).catch(() => undefined);
        }
    }

    private async startFile(
        file: MediaFile,
        {
            itemId,
            profile,
            audioStreamIndex: requestedIndex,
            allowDirectPlay,
            allowHls,
            accessToken,
        }: PlaybackInfoOptions & { profile: DeviceProfile },
    ): Promise<{ mediaSource: MediaSource; token?: string } | null> {
        const isAvailable = file.audioStreams.some(({ index }) => index === requestedIndex && !isTrackHidden(file, index));
        const audioStreamIndex = isAvailable ? requestedIndex : getDefaultAudioIndex(file);
        const { source } = await this.playbackService.start({
            itemId,
            fileId: file.id,
            audioStreamIndex,
            device: toPlaybackDevice(profile, file, { audioStreamIndex, allowDirectPlay, allowHls }),
            viewerId: DEFAULT_VIEWER_ID,
            tokenLifetimeSeconds: TOKEN_LIFETIME_SECONDS,
        });
        if (!source) {
            return null;
        }
        const isFilePlayed = source.method === PlaybackMethod.directPlay;
        const mediaSource = {
            ...getMediaSource(file, {
                profiles: profile.SubtitleProfiles ?? undefined,
                isFilePlayed,
                getUrl: getSubtitleUrl(itemId, file, accessToken),
            }),
            DefaultAudioStreamIndex: audioStreamIndex,
            SupportsDirectPlay: isFilePlayed,
            SupportsDirectStream: isFilePlayed,
            SupportsTranscoding: !isFilePlayed,
        };
        if (isFilePlayed) {
            return { mediaSource };
        }
        const query = new URLSearchParams({ MediaSourceId: toJellyfinId(file.id), PlaySessionId: source.token, ApiKey: accessToken });
        return {
            mediaSource: {
                ...mediaSource,
                TranscodingUrl: `/Videos/${toJellyfinId(itemId)}/master.m3u8?${query}`,
                TranscodingSubProtocol: "hls",
                TranscodingContainer: "mp4",
            },
            token: source.token,
        };
    }

    private async findFiles(itemId: string): Promise<MediaFile[]> {
        const files = await this.entityManager.find(
            MediaFile,
            { problem: null, $or: [{ title: { id: itemId, type: TitleType.movie } }, { episodes: { id: itemId } }] },
            { orderBy: { path: "asc" } },
        );
        return groupByEdition(files).flatMap((edition) => edition.files);
    }
}

/** Relative to the address of the server, like all addresses for the apps */
function getSubtitleUrl(itemId: string, file: MediaFile, accessToken: string): (index: number) => string {
    const query = new URLSearchParams({ ApiKey: accessToken });
    return (index) => `/Videos/${toJellyfinId(itemId)}/${toJellyfinId(file.id)}/Subtitles/${index}/0/Stream.vtt?${query}`;
}
