import type { EntityManager } from "@mikro-orm/postgresql";

import { PlaybackState } from "./entities/playback-state.entity";
import { hasReachedEnd } from "./playback-progress";

/**
 * Forgets how far the viewer is in a movie or series and hides it from the started titles until they watch it again. What they have watched
 * to the end stays watched. Returns `false` if they have not started the title.
 */
export async function resetPlaybackStates(entityManager: EntityManager, viewerId: string, titleId: string): Promise<boolean> {
    const states = await entityManager.find(PlaybackState, {
        viewerId,
        $or: [{ title: titleId }, { episode: { season: { title: titleId } } }],
    });
    for (const state of states) {
        if (!state.isWatched) {
            entityManager.remove(state);
            continue;
        }
        // The position at the end shows that the next episode follows
        if (!hasReachedEnd(state)) {
            state.positionMs = 0;
        }
        state.isDismissed = true;
    }
    await entityManager.flush();
    return states.length > 0;
}
