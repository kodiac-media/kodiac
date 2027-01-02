interface Progress {
    positionMs: number;
    durationMs: number;
}

/** Only the credits are left after this part of the video. */
export const WATCHED_RATIO = 0.9;

export function hasReachedEnd({ positionMs, durationMs }: Progress): boolean {
    return durationMs > 0 && positionMs >= durationMs * WATCHED_RATIO;
}

export function getResumePosition(progress: Progress): number {
    return hasReachedEnd(progress) ? 0 : progress.positionMs;
}

interface EpisodeProgress extends Progress {
    lastWatchedAt: Date;
    isWatched: boolean;
}

/**
 * Returns the episode with which the viewer continues: the last one if it is not finished, otherwise the one after it.
 * After the last episode, it starts again with the first one.
 */
export function pickEpisodeToWatch<Episode extends { id: string }>(
    episodes: Episode[],
    progressByEpisodeId: ReadonlyMap<string, EpisodeProgress>,
): Episode | undefined {
    let last: { index: number; progress: EpisodeProgress } | undefined;
    for (const [index, { id }] of episodes.entries()) {
        const progress = progressByEpisodeId.get(id);
        if (progress && (!last || progress.lastWatchedAt > last.progress.lastWatchedAt)) {
            last = { index, progress };
        }
    }
    if (!last) {
        return episodes[0];
    }
    return episodes[hasReachedEnd(last.progress) ? last.index + 1 : last.index] ?? episodes[0];
}
