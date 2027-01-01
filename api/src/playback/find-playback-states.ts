import type { EntityManager, FilterQuery } from "@mikro-orm/postgresql";

import { PlaybackState } from "./entities/playback-state.entity";

/** Returns the states of movies and episodes, the last watched ones first. A movie has one for each edition. */
export async function findPlaybackStates(entityManager: EntityManager, viewerId: string, itemIds: string[]): Promise<PlaybackState[]> {
    const where: FilterQuery<PlaybackState> = { viewerId, $or: [{ title: { $in: itemIds } }, { episode: { $in: itemIds } }] };
    return entityManager.find(PlaybackState, where, { orderBy: { lastWatchedAt: "desc" } });
}
