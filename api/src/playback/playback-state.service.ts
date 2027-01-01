import { EntityManager, type FilterQuery } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Episode } from "@src/library/entities/episode.entity";
import { isFirstInFile } from "@src/library/episodes-in-file";
import { randomUUID } from "crypto";

import { PlaybackState } from "./entities/playback-state.entity";
import { PlaybackService } from "./playback.service";
import { hasReachedEnd, pickEpisodeToWatch } from "./playback-progress";

interface Progress {
    itemId: string;
    positionMs: number;
    durationMs: number;
}

/** Stores how far a viewer has watched. Independent of GraphQL, so that other APIs can use it as well. */
@Injectable()
export class PlaybackStateService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly playbackService: PlaybackService,
    ) {}

    /** Returns `null` if there is no movie or episode with this ID. */
    async report(viewerId: string, { itemId, positionMs, durationMs }: Progress): Promise<PlaybackState | null> {
        const item = await this.playbackService.findItem(itemId);
        if (!item) {
            return null;
        }

        const progress = { positionMs: Math.round(Math.min(positionMs, durationMs)), durationMs: Math.round(durationMs) };
        const { episode, title } = item;
        const existing = await this.entityManager.findOne(PlaybackState, { viewerId, ...(episode ? { episode } : { title }) });
        // Reports can arrive at the same time, for example when the viewer jumps and closes the player
        return this.entityManager.upsert(
            PlaybackState,
            {
                // Only used for a new state
                id: randomUUID(),
                viewerId,
                title: episode ? null : title,
                episode: episode ?? null,
                ...progress,
                isWatched: existing?.isWatched || hasReachedEnd(progress),
                lastWatchedAt: new Date(),
            },
            {
                onConflictFields: ["viewerId", episode ? "episode" : "title"],
                onConflictMergeFields: ["positionMs", "durationMs", "isWatched", "lastWatchedAt"],
            },
        );
    }

    async find(viewerId: string, itemIds: string[]): Promise<PlaybackState[]> {
        const where: FilterQuery<PlaybackState> = { viewerId, $or: [{ title: { $in: itemIds } }, { episode: { $in: itemIds } }] };
        return this.entityManager.find(PlaybackState, where);
    }

    /** Returns the episode with which the viewer continues the series. */
    async findEpisodeToWatch(viewerId: string, titleId: string): Promise<Episode | null> {
        const episodes = await this.entityManager.find(
            Episode,
            { season: { title: titleId }, files: { $some: { problem: null } } },
            { orderBy: { season: { number: "asc" }, number: "asc" }, populate: ["season", "files.episodes"] },
        );
        const playable = episodes.filter((episode) => isFirstInFile(episode, episode.files.getItems()));
        // Specials come after the other seasons
        const isSpecial = (episode: Episode) => episode.season.getEntity().number === 0;
        const sorted = [...playable.filter((episode) => !isSpecial(episode)), ...playable.filter(isSpecial)];

        const states = await this.find(
            viewerId,
            sorted.map(({ id }) => id),
        );
        return pickEpisodeToWatch(sorted, new Map(states.map((state) => [state.itemId, state]))) ?? null;
    }
}
