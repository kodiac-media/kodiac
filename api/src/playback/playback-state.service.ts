import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Episode } from "@src/library/entities/episode.entity";
import { TitleType } from "@src/library/entities/library.enums";
import { Title } from "@src/library/entities/title.entity";
import { isFirstInFile } from "@src/library/episodes-in-file";
import { randomUUID } from "crypto";

import type { ItemToWatch } from "./dto/playback.object";
import { PlaybackState } from "./entities/playback-state.entity";
import { findPlaybackStates } from "./find-playback-states";
import { PlaybackService } from "./playback.service";
import { hasReachedEnd, pickEpisodeToWatch } from "./playback-progress";

interface Progress {
    itemId: string;
    edition?: string;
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
    async report(viewerId: string, { itemId, edition = "", positionMs, durationMs }: Progress): Promise<PlaybackState | null> {
        const item = await this.playbackService.findItem(itemId);
        if (!item) {
            return null;
        }

        const progress = { positionMs: Math.round(Math.min(positionMs, durationMs)), durationMs: Math.round(durationMs) };
        const { episode, title } = item;
        const existing = await findPlaybackStates(this.entityManager, viewerId, [itemId]);
        // Reports can arrive at the same time, for example when the viewer jumps and closes the player
        return this.entityManager.upsert(
            PlaybackState,
            {
                // Only used for a new state
                id: randomUUID(),
                viewerId,
                title: episode ? null : title,
                episode: episode ?? null,
                edition: episode ? "" : edition,
                ...progress,
                isWatched: existing.some(({ isWatched }) => isWatched) || hasReachedEnd(progress),
                lastWatchedAt: new Date(),
            },
            {
                onConflictFields: episode ? ["viewerId", "episode"] : ["viewerId", "title", "edition"],
                onConflictMergeFields: ["positionMs", "durationMs", "isWatched", "lastWatchedAt"],
            },
        );
    }

    /** Returns one state for each item. For a movie, it is the one of the last watched edition. */
    async find(viewerId: string, itemIds: string[]): Promise<PlaybackState[]> {
        const states = await findPlaybackStates(this.entityManager, viewerId, itemIds);
        const knownIds = new Set<string>();
        return states.filter(({ itemId }) => !knownIds.has(itemId) && knownIds.add(itemId));
    }

    async findOfEditions(viewerId: string, titleId: string): Promise<PlaybackState[]> {
        return findPlaybackStates(this.entityManager, viewerId, [titleId]);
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

    /** Returns what the viewer watches next in each of the movies and series. Leaves out titles without a file that can be played. */
    async findItemsToWatch(viewerId: string, titleIds: string[]): Promise<ItemToWatch[]> {
        const titles = await this.entityManager.find(Title, { id: { $in: titleIds }, files: { $some: { problem: null } } });
        const items = await Promise.all(titles.map((title) => this.findItemToWatch(viewerId, title)));
        return items.filter((item) => item !== null);
    }

    private async findItemToWatch(viewerId: string, title: Title): Promise<ItemToWatch | null> {
        const episode = title.type === TitleType.series ? await this.findEpisodeToWatch(viewerId, title.id) : undefined;
        if (episode === null) {
            return null;
        }
        const [state] = await this.find(viewerId, [episode?.id ?? title.id]);
        // A finished series starts again with its first episode, which has been watched already
        const canContinue = state
            ? state.resumePositionMs > 0
            : episode !== undefined && (await this.entityManager.count(PlaybackState, { viewerId, episode: { season: { title: title.id } } })) > 0;
        return { title, episode, state, canContinue };
    }
}
