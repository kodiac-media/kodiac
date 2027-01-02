import { type EntityManager, ref } from "@mikro-orm/postgresql";
import { PlaybackState } from "@src/playback/entities/playback-state.entity";

import type { Episode } from "../entities/episode.entity";
import { EpisodeTranslation } from "../entities/episode-translation.entity";
import { lock } from "../locked-fields";

/**
 * Keeps what viewers have watched and what was changed manually if a file becomes another episode and its previous one is deleted.
 * Values of `to` take precedence. Needs the loaded translations.
 */
export async function moveEpisodeData(em: EntityManager, from: Episode, to: Episode): Promise<void> {
    moveManualChanges(em, from, to);

    const states = await em.find(PlaybackState, { episode: from });
    if (states.length === 0) {
        return;
    }
    const existing = await em.find(PlaybackState, { episode: to.id, viewerId: { $in: states.map(({ viewerId }) => viewerId) } });
    for (const state of states) {
        const other = existing.find(({ viewerId }) => viewerId === state.viewerId);
        if (!other) {
            state.episode = ref(to);
            continue;
        }
        const { positionMs, durationMs, lastWatchedAt, isDismissed } = state.lastWatchedAt > other.lastWatchedAt ? state : other;
        em.assign(other, { positionMs, durationMs, lastWatchedAt, isDismissed, isWatched: state.isWatched || other.isWatched });
        em.remove(state);
    }
}

function moveManualChanges(em: EntityManager, from: Episode, to: Episode): void {
    if (from.isStillLocked && from.stillPath && !to.isStillLocked) {
        to.chooseStill(from.stillPath);
    }
    for (const { language, lockedFields, ...texts } of from.translations.getItems().filter((translation) => translation.lockedFields.length > 0)) {
        let translation = to.translations.getItems().find((candidate) => candidate.language === language);
        if (!translation) {
            translation = em.create(EpisodeTranslation, { episode: ref(to), language });
            to.translations.add(translation);
        }
        for (const field of lockedFields.filter((field) => !translation.lockedFields.includes(field))) {
            translation[field] = texts[field];
            translation.lockedFields = lock(translation.lockedFields, field);
        }
    }
}
