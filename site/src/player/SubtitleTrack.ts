import { parseVtt } from "./parseVtt";

const PART_SECONDS = 5 * 60;
/** The next part is loaded this long before it is needed. */
const PRELOAD_SECONDS = 60;
const RETRY_DELAY_MS = 5_000;
/** Lines from the bottom while the controls are visible */
const RAISED_LINE = -4;

/** Loads the subtitles around the current position. The browser shows them itself, so that they also work in the fullscreen of iPhones. */
export class SubtitleTrack {
    private readonly track: TextTrack;
    private index: number | null = null;
    private url?: string;
    private selection = new AbortController();
    private readonly parts = new Set<number>();
    private readonly cueKeys = new Set<string>();
    private isRaised = false;

    constructor(video: HTMLVideoElement) {
        this.track = video.addTextTrack("subtitles");
        this.track.mode = "disabled";
    }

    /** A new URL for the same subtitles keeps what is already loaded. */
    select(subtitle: { index: number; url: string } | null): void {
        this.selection.abort();
        this.selection = new AbortController();
        this.url = subtitle?.url;
        const index = subtitle?.index ?? null;
        if (index !== this.index) {
            this.index = index;
            this.clear();
        }
        this.track.mode = subtitle ? "showing" : "disabled";
    }

    /** Keeps the subtitles until there is a new source. */
    pause(): void {
        this.selection.abort();
        this.url = undefined;
    }

    destroy(): void {
        this.select(null);
    }

    update(position: number): void {
        const part = Math.floor(position / PART_SECONDS);
        this.load(part);
        if ((part + 1) * PART_SECONDS - position < PRELOAD_SECONDS) {
            this.load(part + 1);
        }
    }

    setRaised(isRaised: boolean): void {
        this.isRaised = isRaised;
        for (const cue of Array.from(this.track.cues ?? []) as VTTCue[]) {
            if (cue.line !== 0) {
                cue.line = this.getLine();
            }
        }
    }

    private getLine(): VTTCue["line"] {
        return this.isRaised ? RAISED_LINE : "auto";
    }

    private clear(): void {
        // The list is only available while the track is active
        this.track.mode = "hidden";
        Array.from(this.track.cues ?? []).forEach((cue) => this.track.removeCue(cue));
        this.parts.clear();
        this.cueKeys.clear();
    }

    private load(part: number): void {
        if (this.url && !this.parts.has(part)) {
            this.parts.add(part);
            void this.fetchPart(this.url, part, this.selection.signal);
        }
    }

    private async fetchPart(url: string, part: number, signal: AbortSignal): Promise<void> {
        const from = part * PART_SECONDS * 1000;
        try {
            const response = await fetch(`${url}?from=${from}&to=${from + PART_SECONDS * 1000}`, { signal });
            if (!response.ok) {
                throw new Error(`Cannot load subtitles: ${response.status}`);
            }
            const cues = parseVtt(await response.text());
            if (signal.aborted) {
                return;
            }
            for (const { start, end, text, isAtTop } of cues) {
                // Subtitles at the border belong to both parts
                const key = `${start} ${end} ${text}`;
                if (!this.cueKeys.has(key)) {
                    this.cueKeys.add(key);
                    const cue = new VTTCue(start, end, text);
                    cue.line = isAtTop ? 0 : this.getLine();
                    this.track.addCue(cue);
                }
            }
        } catch (error) {
            if (signal.aborted) {
                this.parts.delete(part);
                return;
            }
            console.error(error);
            setTimeout(() => !signal.aborted && this.parts.delete(part), RETRY_DELAY_MS);
        }
    }
}
