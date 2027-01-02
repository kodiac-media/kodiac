import { reportPlaybackProgress, waitForPlaybackReports } from "@src/playback/playbackStates";
import type Hls from "hls.js/light";

import { detectDevice, type Device } from "./detectDevice";
import {
    type ConversionStatistics,
    loadConversionStatistics,
    type Playback,
    type PlaybackFile,
    type PlaybackSource,
    renewPlayback,
    startPlayback,
    type Subtitle,
} from "./playbackApi";
import { SubtitleTrack } from "./SubtitleTrack";

export type PlayerError =
    | { type: "format"; problem: NonNullable<Playback["problem"]>; file?: PlaybackFile | null }
    | { type: "busy" | "fileMissing" | "playback" | "unreachable" };

export interface PlayerState {
    status: "loading" | "ready" | "failed";
    error?: PlayerError;
    file?: PlaybackFile | null;
    method?: PlaybackSource["method"];
    audioStreamIndex?: number | null;
    isAudioConverted?: boolean;
    /** Quality that the viewer has chosen, `null` for the original */
    maxHeight?: number | null;
    selectableHeights?: number[];
    subtitles?: Subtitle[];
    /** `null` without subtitles, `undefined` as long as neither the viewer nor the API has chosen */
    subtitleIndex?: number | null;
    isPlaying: boolean;
    isWaiting: boolean;
    hasEnded: boolean;
    /** In seconds, like all other times */
    position: number;
    duration: number;
    bufferedUntil: number;
    volume: number;
    isMuted: boolean;
}

export interface PlayerStatistics {
    conversion: ConversionStatistics | null;
    /** Size of the picture that the browser receives */
    width: number;
    height: number;
    /** In CSS pixels */
    displayWidth: number;
    displayHeight: number;
    frames: number;
    droppedFrames: number;
    bufferedSeconds: number;
}

interface PlayerOptions {
    itemId: string;
    /** Defaults to the edition that the viewer watched last */
    edition?: string;
    startsFromBeginning: boolean;
}

interface LoadOptions {
    /** Defaults to the last position of the viewer */
    position?: number;
    audioStreamIndex?: number | null;
    fileId?: string;
}

interface AudioTrackList {
    length: number;
    [index: number]: { enabled: boolean };
}

const REPORT_INTERVAL_MS = 10_000;
const RENEW_RETRY_MS = 20_000;
/** A second failure within this time is final. */
const RECOVERY_INTERVAL_MS = 15_000;
const SEEK_CHECK_INTERVAL_MS = 200;
const VOLUME_STORAGE_KEY = "kodiac-volume";
/** Only for this tab, so that a slow connection on the way does not affect later visits */
const QUALITY_STORAGE_KEY = "kodiac-quality";

const initialState: PlayerState = {
    status: "loading",
    isPlaying: false,
    isWaiting: true,
    hasEnded: false,
    position: 0,
    duration: 0,
    bufferedUntil: 0,
    volume: 1,
    isMuted: false,
};

function getHlsUrl(url: string, position: number): string {
    return `${url}?start=${position}`;
}

/** Length of the buffered parts that do not contain the position */
function getSecondsLoadedElsewhere({ buffered }: HTMLVideoElement, position: number): number {
    let seconds = 0;
    for (let index = 0; index < buffered.length; index++) {
        const [start, end] = [buffered.start(index), buffered.end(index)];
        if (position < start || position > end) {
            seconds += end - start;
        }
    }
    return seconds;
}

/** Plays a movie or episode in a video element. Chooses the source, keeps it valid and reports the progress. */
export class PlayerController {
    private state = initialState;
    private readonly subscribers = new Set<() => void>();
    private readonly lifetime = new AbortController();
    private readonly device: Device;
    private readonly subtitleTrack: SubtitleTrack;

    private loading?: AbortController;
    private hls?: Hls;
    private source?: PlaybackSource;
    private renewTimer?: ReturnType<typeof setTimeout>;
    private renewAt = 0;
    private lastRecoveryAt = -Infinity;
    private seekTimer?: ReturnType<typeof setInterval>;
    /** Position at which the current source starts, until the browser has reached it */
    private startPosition?: number;
    private isResumePositionLoaded = false;
    private shouldPlay = true;
    /** Nothing is reported if the viewer only opens the player and leaves again. */
    private hasProgress = false;

    constructor(
        private readonly video: HTMLVideoElement,
        private readonly options: PlayerOptions,
    ) {
        this.device = detectDevice();
        this.subtitleTrack = new SubtitleTrack(video);
        this.restoreVolume();
        this.addListeners();
        void this.load({ position: options.startsFromBeginning ? 0 : undefined });
    }

    getState = (): PlayerState => this.state;

    subscribe = (subscriber: () => void): (() => void) => {
        this.subscribers.add(subscriber);
        return () => this.subscribers.delete(subscriber);
    };

    togglePlay = (): void => {
        if (this.video.paused) {
            this.shouldPlay = true;
            void this.play();
        } else {
            this.shouldPlay = false;
            this.video.pause();
        }
    };

    seekTo = (position: number): void => {
        const target = Math.min(Math.max(position, 0), this.state.duration || Infinity);
        this.hasProgress = true;
        if (this.startPosition === undefined) {
            this.video.currentTime = target;
        } else {
            // The browser has not opened the source yet
            this.startPosition = target;
        }
        this.update({ position: target, hasEnded: false });
    };

    seekBy = (seconds: number): void => {
        this.seekTo(this.state.position + seconds);
    };

    setVolume = (volume: number): void => {
        this.video.volume = Math.min(Math.max(volume, 0), 1);
        this.video.muted = this.video.volume === 0;
    };

    toggleMuted = (): void => {
        if (this.video.muted && this.video.volume === 0) {
            this.video.volume = 1;
        }
        this.video.muted = !this.video.muted;
    };

    selectAudioTrack = (index: number): void => {
        if (index === this.state.audioStreamIndex) {
            return;
        }
        if (this.state.method === "directPlay" && this.enableAudioTrack(index)) {
            this.update({ audioStreamIndex: index });
            return;
        }
        this.report();
        void this.load({ position: this.state.position, audioStreamIndex: index, fileId: this.state.file?.id });
    };

    /** `null` plays the original. */
    selectQuality = (maxHeight: number | null): void => {
        storeQuality(maxHeight);
        if (maxHeight !== (this.state.maxHeight ?? null)) {
            this.report();
            void this.load({ position: this.state.position, audioStreamIndex: this.state.audioStreamIndex, fileId: this.state.file?.id });
        }
    };

    /** `null` hides the subtitles. */
    selectSubtitle = (index: number | null): void => {
        const subtitle = this.source?.subtitles.find((candidate) => candidate.index === index) ?? null;
        this.subtitleTrack.select(subtitle);
        this.subtitleTrack.update(this.state.position);
        this.update({ subtitleIndex: subtitle?.index ?? null });
    };

    /** Makes room for the controls. */
    setSubtitlesRaised = (isRaised: boolean): void => {
        this.subtitleTrack.setRaised(isRaised);
    };

    retry = (): void => {
        this.lastRecoveryAt = -Infinity;
        const errorType = this.state.error?.type;
        if (errorType === "busy" || errorType === "playback") {
            // The original may not have to be converted. Without a connection, the quality is not the reason.
            storeQuality(null);
        }
        void this.reload();
    };

    loadStatistics = async (): Promise<PlayerStatistics> => {
        const url = this.source?.statisticsUrl;
        const conversion = url ? await loadConversionStatistics(url) : null;
        const { video } = this;
        const { totalVideoFrames, droppedVideoFrames } = video.getVideoPlaybackQuality();
        return {
            conversion,
            width: video.videoWidth,
            height: video.videoHeight,
            displayWidth: video.clientWidth,
            displayHeight: video.clientHeight,
            frames: totalVideoFrames,
            droppedFrames: droppedVideoFrames,
            bufferedSeconds: Math.max(this.getBufferedUntil() - video.currentTime, 0),
        };
    };

    destroy(): void {
        this.report();
        this.lifetime.abort();
        this.release();
        this.subtitleTrack.destroy();
        this.subscribers.clear();
    }

    private update(changes: Partial<PlayerState>): void {
        this.state = { ...this.state, ...changes };
        this.subscribers.forEach((subscriber) => subscriber());
    }

    private async load({ position, audioStreamIndex, fileId }: LoadOptions): Promise<void> {
        this.release();
        const loading = new AbortController();
        this.loading = loading;
        const { signal } = loading;
        this.startPosition = position ?? 0;
        this.update({ status: "loading", error: undefined, isWaiting: true, hasEnded: false, bufferedUntil: 0, position: this.startPosition });

        try {
            if (position === undefined) {
                await waitForPlaybackReports();
            }
            const playback = await startPlayback({
                itemId: this.options.itemId,
                edition: this.state.file ? (this.state.file.edition ?? "") : this.options.edition,
                device: this.device.capabilities,
                fileId,
                audioStreamIndex: audioStreamIndex ?? undefined,
                maxHeight: restoreQuality(),
                signal,
            });
            if (signal.aborted) {
                return;
            }
            // The viewer may have jumped in the meantime
            this.startPosition ||= position ?? (playback.resumePositionMs ?? 0) / 1000;
            this.isResumePositionLoaded = true;

            const { file, source, problem } = playback;
            this.update({ file, duration: (file?.durationMs ?? 0) / 1000, position: this.startPosition });
            if (!source) {
                this.fail({ type: "format", problem: problem ?? "noFile", file });
                return;
            }
            this.source = source;
            const { method, audioStreamIndex: selectedAudioIndex, isAudioConverted, maxHeight, selectableHeights, subtitles } = source;
            this.update({ method, audioStreamIndex: selectedAudioIndex, isAudioConverted, maxHeight, selectableHeights, subtitles });
            this.selectSubtitle(this.state.subtitleIndex === undefined ? (source.defaultSubtitleIndex ?? null) : this.state.subtitleIndex);
            this.scheduleRenewal(source.renewIntervalSeconds * 1000);
            await this.open(source, signal);
        } catch (error) {
            if (!signal.aborted) {
                console.error(error);
                this.fail({ type: "unreachable" });
            }
        }
    }

    private async open({ method, url }: PlaybackSource, signal: AbortSignal): Promise<void> {
        const position = this.startPosition ?? 0;
        if (method !== "directPlay" && this.device.hlsSupport === "mediaSource") {
            const { default: HlsPlayer } = await import("hls.js/light");
            if (signal.aborted) {
                return;
            }
            const hls = new HlsPlayer({ startPosition: position, maxBufferLength: 40, backBufferLength: 60 });
            this.hls = hls;
            hls.on(HlsPlayer.Events.ERROR, (_, { fatal, response }) => {
                // hls.js would try again for a while with an invalid token
                if (fatal || response?.code === 401 || response?.code === 404) {
                    void this.recover();
                }
            });
            hls.loadSource(getHlsUrl(url, position));
            hls.attachMedia(this.video);
        } else {
            this.video.src = method === "directPlay" ? url : getHlsUrl(url, position);
            // Browsers load directly at this position, instead of the beginning first
            this.video.currentTime = position;
        }
        if (this.shouldPlay) {
            await this.play();
        }
    }

    /**
     * After some jumps, browsers with their own HLS player load all segments up to the new position instead of only the ones
     * they need. Opening the source again at that position is much faster.
     */
    private watchSeek(): void {
        clearInterval(this.seekTimer);
        const { video, source } = this;
        if (!source || source.method === "directPlay" || this.hls || this.startPosition !== undefined) {
            return;
        }
        const position = video.currentTime;
        let loaded = getSecondsLoadedElsewhere(video, position);
        let increases = 0;
        this.seekTimer = setInterval(() => {
            if (!video.seeking || this.source !== source) {
                clearInterval(this.seekTimer);
                return;
            }
            const loadedNow = getSecondsLoadedElsewhere(video, position);
            increases += loadedNow > loaded ? 1 : 0;
            loaded = loadedNow;
            // One segment may still have been on its way before the jump
            if (increases > 1) {
                clearInterval(this.seekTimer);
                this.startPosition = position;
                void this.open(source, (this.loading ?? this.lifetime).signal);
            }
        }, SEEK_CHECK_INTERVAL_MS);
    }

    private async play(): Promise<void> {
        try {
            await this.video.play();
        } catch (error) {
            // Without a click on the page, browsers may forbid playback with sound. Other errors trigger an event.
            if (error instanceof DOMException && error.name === "NotAllowedError") {
                this.shouldPlay = false;
                this.update({ isPlaying: false });
            }
        }
    }

    /** Stops the source and frees its resources in the media service. */
    private release(): void {
        this.loading?.abort();
        clearTimeout(this.renewTimer);
        clearInterval(this.seekTimer);
        this.hls?.destroy();
        this.hls = undefined;
        this.subtitleTrack.pause();
        if (this.source) {
            navigator.sendBeacon(this.source.stopUrl);
            this.source = undefined;
        }
        this.startPosition ??= this.video.currentTime;
        if (this.video.hasAttribute("src")) {
            this.video.removeAttribute("src");
            this.video.load();
        }
    }

    private async reload(): Promise<void> {
        const { position, audioStreamIndex, file } = this.state;
        await this.load({ position: this.isResumePositionLoaded ? position : undefined, audioStreamIndex, fileId: file?.id });
    }

    private fail(error: PlayerError): void {
        this.release();
        this.update({ status: "failed", error, isPlaying: false, isWaiting: false });
    }

    /** Continues with a new source at the same position, because the token may have expired or the media service was restarted. */
    private async recover(): Promise<void> {
        const { source } = this;
        const { signal } = this.loading ?? this.lifetime;
        if (!source) {
            return;
        }
        const status = await getStatus(source.url, signal);
        if (signal.aborted) {
            return;
        }
        if (status === null) {
            this.fail({ type: "unreachable" });
            return;
        }
        if (status === 404 || status === 503) {
            this.fail({ type: status === 404 ? "fileMissing" : "busy" });
            return;
        }

        const isFileRejected = source.method === "directPlay" && status < 400;
        if (isFileRejected) {
            // The browser cannot play this file, although it claims to support the format
            this.device.capabilities = { ...this.device.capabilities, files: [] };
        } else if (performance.now() - this.lastRecoveryAt < RECOVERY_INTERVAL_MS) {
            this.fail({ type: "playback" });
            return;
        } else {
            this.lastRecoveryAt = performance.now();
        }
        await this.reload();
    }

    private scheduleRenewal(delay: number): void {
        clearTimeout(this.renewTimer);
        this.renewAt = Date.now() + delay;
        this.renewTimer = setTimeout(() => void this.renew(), delay);
    }

    private async renew(): Promise<void> {
        const { source } = this;
        if (!source) {
            return;
        }
        let isExpired = false;
        try {
            const url = await renewPlayback(source.token);
            isExpired = !url || [401, 404].includes((await fetch(url, { method: "POST" })).status);
        } catch {
            if (this.source === source) {
                this.scheduleRenewal(RENEW_RETRY_MS);
            }
            return;
        }
        if (this.source !== source) {
            return;
        }
        if (isExpired) {
            await this.reload();
        } else {
            this.scheduleRenewal(source.renewIntervalSeconds * 1000);
        }
    }

    private report(): void {
        const { duration, position } = this.state;
        if (this.hasProgress && duration > 0) {
            reportPlaybackProgress({
                itemId: this.options.itemId,
                edition: this.state.file?.edition ?? "",
                positionMs: position * 1000,
                durationMs: duration * 1000,
            });
        }
    }

    /** Returns `false` if the browser cannot switch between the tracks. */
    private enableAudioTrack(index: number): boolean {
        const { audioTracks } = this.video as { audioTracks?: AudioTrackList };
        const streams = this.state.file?.audioStreams ?? [];
        if (!audioTracks || audioTracks.length !== streams.length) {
            return false;
        }
        streams.forEach((stream, position) => {
            audioTracks[position].enabled = stream.index === index;
        });
        return true;
    }

    private addListeners(): void {
        const { video } = this;
        const { signal } = this.lifetime;
        const on = (type: keyof HTMLVideoElementEventMap, listener: () => void) => {
            // Events of a released source are not relevant anymore
            video.addEventListener(type, () => this.source && listener(), { signal });
        };

        on("loadedmetadata", () => this.handleMetadata());
        on("loadeddata", () => {
            if (video.videoWidth === 0) {
                void this.recover();
            }
        });
        on("durationchange", () => {
            if (Number.isFinite(video.duration) && video.duration > 0) {
                this.update({ duration: video.duration });
            }
        });
        on("timeupdate", () => {
            if (this.startPosition === undefined && !video.seeking) {
                this.update({ position: video.currentTime });
                this.subtitleTrack.update(video.currentTime);
            }
        });
        on("progress", () => this.update({ bufferedUntil: this.getBufferedUntil() }));
        on("play", () => this.update({ isPlaying: true, hasEnded: false }));
        on("playing", () => {
            this.hasProgress = true;
            this.update({ isPlaying: true, isWaiting: false });
        });
        on("pause", () => {
            this.update({ isPlaying: false });
            this.report();
        });
        on("waiting", () => this.update({ isWaiting: true }));
        on("seeking", () => {
            // Browsers can have their own controls, for example in fullscreen on iPhones
            const position = this.startPosition ?? video.currentTime;
            this.update({ isWaiting: true, position });
            this.subtitleTrack.update(position);
            this.watchSeek();
        });
        on("seeked", () => {
            this.update({ isWaiting: false, bufferedUntil: this.getBufferedUntil() });
            this.report();
        });
        on("canplay", () => this.update({ isWaiting: false }));
        on("ended", () => {
            this.shouldPlay = false;
            this.update({ hasEnded: true, isPlaying: false, isWaiting: false, position: this.state.duration });
            this.report();
        });
        on("error", () => {
            // hls.js reports its own errors
            if (!this.hls) {
                void this.recover();
            }
        });
        video.addEventListener("volumechange", () => this.storeVolume(), { signal });

        const reportTimer = setInterval(() => {
            if (this.state.isPlaying) {
                this.report();
            }
        }, REPORT_INTERVAL_MS);
        signal.addEventListener("abort", () => clearInterval(reportTimer));

        window.addEventListener(
            "pagehide",
            () => {
                this.report();
                this.release();
            },
            { signal },
        );
        window.addEventListener("pageshow", ({ persisted }) => persisted && void this.reload(), { signal });
        document.addEventListener(
            "visibilitychange",
            () => {
                // Timers don't run while the device sleeps
                if (document.visibilityState === "visible" && this.source && Date.now() > this.renewAt) {
                    void this.renew();
                }
            },
            { signal },
        );
    }

    private handleMetadata(): void {
        const position = this.startPosition ?? 0;
        this.startPosition = undefined;
        if (Math.abs(this.video.currentTime - position) > 1) {
            this.video.currentTime = position;
        }
        this.update({ status: "ready" });

        const { method, audioStreamIndex } = this.state;
        if (method === "directPlay" && this.device.capabilities.canSelectAudioTrack && typeof audioStreamIndex === "number") {
            if (!this.enableAudioTrack(audioStreamIndex)) {
                this.device.capabilities = { ...this.device.capabilities, canSelectAudioTrack: false };
                void this.reload();
            }
        }
    }

    private getBufferedUntil(): number {
        const { buffered, currentTime } = this.video;
        for (let index = 0; index < buffered.length; index++) {
            if (buffered.start(index) <= currentTime + 0.5 && buffered.end(index) > currentTime) {
                return buffered.end(index);
            }
        }
        return currentTime;
    }

    private restoreVolume(): void {
        try {
            const stored = localStorage.getItem(VOLUME_STORAGE_KEY);
            if (stored !== null) {
                this.video.volume = Math.min(Math.max(Number(stored) || 0, 0), 1);
            }
        } catch {
            // The storage can be disabled
        }
        this.state = { ...this.state, volume: this.video.volume };
    }

    private storeVolume(): void {
        const { volume, muted } = this.video;
        this.update({ volume, isMuted: muted });
        try {
            localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
        } catch {
            // The storage can be disabled
        }
    }
}

function restoreQuality(): number | undefined {
    try {
        return Number(sessionStorage.getItem(QUALITY_STORAGE_KEY)) || undefined;
    } catch {
        // The storage can be disabled
        return undefined;
    }
}

function storeQuality(maxHeight: number | null): void {
    try {
        if (maxHeight === null) {
            sessionStorage.removeItem(QUALITY_STORAGE_KEY);
        } else {
            sessionStorage.setItem(QUALITY_STORAGE_KEY, String(maxHeight));
        }
    } catch {
        // The storage can be disabled
    }
}

/** Finds out why a source cannot be loaded, because the video element does not tell. `null` without a response. */
async function getStatus(url: string, signal: AbortSignal): Promise<number | null> {
    const request = new AbortController();
    try {
        const { status } = await fetch(url, { headers: { range: "bytes=0-0" }, signal: AbortSignal.any([signal, request.signal]) });
        return status;
    } catch {
        return null;
    } finally {
        request.abort();
    }
}
