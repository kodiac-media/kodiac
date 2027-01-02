import { EntityManager } from "@mikro-orm/postgresql";
import { Inject, Injectable } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { groupByEdition } from "@src/library/editions";
import { Episode } from "@src/library/entities/episode.entity";
import { TitleType } from "@src/library/entities/library.enums";
import { MediaFile } from "@src/library/entities/media-file.entity";
import { Title } from "@src/library/entities/title.entity";
import { getDefaultAudioIndex, isTrackHidden } from "@src/library/media-file-tracks";
import { randomUUID } from "crypto";

import { decidePlayback, type PlaybackDecision, type PlaybackDevice, PlaybackMethod, PlaybackProblem } from "./decide-playback";
import type { PlayableItem, Playback, PlaybackSource } from "./dto/playback.object";
import { findPlaybackStates } from "./find-playback-states";
import { pickEdition, pickState } from "./pick-edition";
import { PlaybackTokenService } from "./playback-token.service";
import { getPlayableDefaultSubtitleIndex, getPlayableSubtitles } from "./subtitles";

const TOKEN_LIFETIME_SECONDS = 10 * 60;
// Several attempts fit into the lifetime of a token
const RENEW_INTERVAL_SECONDS = 3 * 60;

interface StartOptions {
    itemId: string;
    device: PlaybackDevice;
    /** Empty for the normal edition. Without it, the viewer continues with the last watched one. */
    edition?: string;
    fileId?: string;
    audioStreamIndex?: number;
    viewerId: string;
    /** For clients that cannot renew the token */
    tokenLifetimeSeconds?: number;
}

type SuccessfulDecision = Exclude<PlaybackDecision, { method: null }>;

/** Finds out how a device can play a movie or an episode. Independent of GraphQL, so that other APIs can use it as well. */
@Injectable()
export class PlaybackService {
    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly entityManager: EntityManager,
        private readonly tokenService: PlaybackTokenService,
    ) {}

    /** Returns `null` if there is no movie or episode with this ID. */
    async findItem(id: string): Promise<PlayableItem | null> {
        const movie = await this.entityManager.findOne(Title, { id, type: TitleType.movie });
        if (movie) {
            return { id, title: movie };
        }

        const episode = await this.entityManager.findOne(Episode, id, { populate: ["season.title", "files"] });
        if (!episode) {
            return null;
        }
        const season = episode.season.getEntity();
        const nextEpisode = await this.entityManager.findOne(
            Episode,
            {
                // The same file can contain the following episodes
                files: { $some: { problem: null, id: { $nin: episode.files.getIdentifiers() } } },
                $or: [
                    { season: season.id, number: { $gt: episode.number } },
                    // Specials don't belong to the order of the other seasons
                    ...(season.number > 0 ? [{ season: { title: season.title.id, number: { $gt: season.number } } }] : []),
                ],
            },
            { orderBy: { season: { number: "asc" }, number: "asc" } },
        );
        return { id, title: season.title.getEntity(), episode, nextEpisode: nextEpisode ?? undefined };
    }

    async start({
        itemId,
        device,
        edition: requestedEdition,
        fileId,
        audioStreamIndex,
        viewerId,
        tokenLifetimeSeconds,
    }: StartOptions): Promise<Playback> {
        const files = await this.findFiles(itemId);
        const states = await findPlaybackStates(this.entityManager, viewerId, [itemId]);
        const editions = groupByEdition(files).map(({ name }) => name);
        const edition = pickEdition(editions, states, requestedEdition);
        const options = files
            .filter((file) => (fileId ? file.id === fileId : (file.edition ?? "") === edition))
            .map((file) => ({ file, decision: decidePlayback(file, device, getAudioIndex(file, audioStreamIndex)) }))
            .sort((a, b) => getPriority(b) - getPriority(a));
        const [best] = options;
        if (!best) {
            return { problem: PlaybackProblem.noFile };
        }

        const { file, decision } = best;
        const resumePositionMs = pickState(states, file.edition ?? "", editions)?.resumePositionMs ?? 0;
        return {
            file,
            resumePositionMs,
            ...(decision.method === null
                ? { problem: decision.problem }
                : { source: this.createSource(file, decision, { viewerId, tokenLifetimeSeconds }) }),
        };
    }

    /** Returns the address of the file itself, for clients that know already that they can play it. `null` if the movie or episode has no such file. */
    async createFileUrl({ itemId, fileId, viewerId, tokenLifetimeSeconds }: Omit<StartOptions, "device">): Promise<string | null> {
        const files = await this.findFiles(itemId);
        const file = fileId ? files.find(({ id }) => id === fileId) : groupByEdition(files).at(0)?.files[0];
        if (!file) {
            return null;
        }
        const expiresAt = getExpiry(tokenLifetimeSeconds);
        const token = this.tokenService.seal({ session: randomUUID(), expiresAt, path: file.path, hls: null, viewerId, fileId: file.id });
        return this.getUrl(token, "file");
    }

    /** Returns the address that extends the playback, or `null` if the viewer may not continue. */
    async renew(token: string, viewerId: string): Promise<string | null> {
        const content = this.tokenService.open(token);
        if (!content || content.viewerId !== viewerId) {
            return null;
        }
        const file = await this.entityManager.findOne(MediaFile, content.fileId);
        if (!file || file.path !== content.path) {
            return null;
        }
        return this.getUrl(this.tokenService.seal({ ...content, expiresAt: getExpiry() }), "renew");
    }

    private findFiles(itemId: string): Promise<MediaFile[]> {
        return this.entityManager.find(
            MediaFile,
            {
                problem: null,
                $or: [{ title: { id: itemId, type: TitleType.movie } }, { episodes: { id: itemId } }],
            },
            { orderBy: { path: "asc" } },
        );
    }

    private createSource(
        file: MediaFile,
        decision: SuccessfulDecision,
        { viewerId, tokenLifetimeSeconds }: Pick<StartOptions, "viewerId" | "tokenLifetimeSeconds">,
    ): PlaybackSource {
        const { method, video, audio } = decision;
        const token = this.tokenService.seal({
            session: randomUUID(),
            expiresAt: getExpiry(tokenLifetimeSeconds),
            path: file.path,
            hls:
                decision.method === PlaybackMethod.directPlay
                    ? null
                    : {
                          videoIndex: video.index,
                          videoCodec: video.codec,
                          audio: audio && decision.audioMode ? { index: audio.index, mode: decision.audioMode } : null,
                      },
            viewerId,
            fileId: file.id,
        });
        return {
            method,
            url: this.getUrl(token, method === PlaybackMethod.directPlay ? "file" : "index.m3u8"),
            stopUrl: this.getUrl(token, "stop"),
            token,
            renewIntervalSeconds: RENEW_INTERVAL_SECONDS,
            audioStreamIndex: audio?.index,
            subtitles: getPlayableSubtitles(file).map(({ index, language, title, isForced }) => ({
                index,
                language: language ?? undefined,
                title: title ?? undefined,
                isForced,
                url: this.getUrl(token, `subtitles/${index}`),
            })),
            defaultSubtitleIndex: getPlayableDefaultSubtitleIndex(file),
        };
    }

    getUrl(token: string, name: string): string {
        return `${this.config.mediaService.publicUrl}/${token}/${name}`;
    }
}

function getExpiry(lifetimeSeconds = TOKEN_LIFETIME_SECONDS): number {
    return Math.floor(Date.now() / 1000) + lifetimeSeconds;
}

function getAudioIndex(file: MediaFile, selectedIndex?: number): number | undefined {
    const isAvailable = file.audioStreams.some(({ index }) => index === selectedIndex && !isTrackHidden(file, index));
    return isAvailable ? selectedIndex : getDefaultAudioIndex(file);
}

/** Prefers the highest resolution that the device plays, and then the way with the least work. */
function getPriority({ file, decision }: { file: MediaFile; decision: PlaybackDecision }): number {
    if (decision.method === null) {
        return -1;
    }
    const methods = [PlaybackMethod.convertAudio, PlaybackMethod.remux, PlaybackMethod.directPlay];
    const { width = 0, height = 0 } = file.videoStreams.at(0) ?? {};
    return width * height * methods.length + methods.indexOf(decision.method);
}
