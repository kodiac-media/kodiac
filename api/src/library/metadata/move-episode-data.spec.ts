import type { EntityManager } from "@mikro-orm/postgresql";
import { describe, expect, it, vi } from "vitest";

import type { Episode } from "../entities/episode.entity";
import { Language, TranslatedField } from "../entities/library.enums";
import { moveEpisodeData } from "./move-episode-data";

// The entities need a database
vi.mock("@src/playback/entities/playback-state.entity", () => ({ PlaybackState: class {} }));
vi.mock("../entities/episode-translation.entity", () => ({ EpisodeTranslation: class {} }));
vi.mock("@mikro-orm/postgresql", () => ({ ref: (value: unknown) => value }));

interface State {
    viewerId: string;
    episode: unknown;
    isWatched: boolean;
    positionMs: number;
    durationMs: number;
    lastWatchedAt: Date;
}

const createEpisode = (id: string, name: string | null, lockedFields: TranslatedField[] = []) =>
    ({
        id,
        isStillLocked: false,
        translations: Object.assign([{ language: Language.de, name, overview: null, lockedFields }], {
            getItems() {
                return this;
            },
        }),
    }) as unknown as Episode;

function createEntityManager(states: State[]) {
    const removed: unknown[] = [];
    const em = {
        find: async (_entity: unknown, { episode }: { episode: unknown }) =>
            states.filter((state) => state.episode === episode || (state.episode as Episode).id === episode),
        assign: Object.assign,
        remove: (state: unknown) => removed.push(state),
    };
    return { em: em as unknown as EntityManager, removed };
}

describe("moveEpisodeData", () => {
    const createState = (values: Partial<State>): State => ({
        viewerId: "anna",
        episode: undefined,
        isWatched: false,
        positionMs: 0,
        durationMs: 100,
        lastWatchedAt: new Date("2027-01-01"),
        ...values,
    });

    it("keeps what was watched and the changed texts", async () => {
        const from = createEpisode("1", "My name", [TranslatedField.name]);
        const to = createEpisode("2", "Name of TMDB");
        const state = createState({ episode: from, isWatched: true });

        await moveEpisodeData(createEntityManager([state]).em, from, to);

        expect(state.episode).toBe(to);
        expect(to.translations.getItems()[0]).toMatchObject({ name: "My name", lockedFields: [TranslatedField.name] });
    });

    it("prefers the changed texts of the other episode and joins what was watched", async () => {
        const from = createEpisode("1", "My name", [TranslatedField.name]);
        const to = createEpisode("2", "My other name", [TranslatedField.name]);
        const previous = createState({ episode: from, isWatched: true, positionMs: 90 });
        const current = createState({ episode: to, positionMs: 10, lastWatchedAt: new Date("2027-01-02") });

        const { em, removed } = createEntityManager([previous, current]);
        await moveEpisodeData(em, from, to);

        expect(to.translations.getItems()[0].name).toBe("My other name");
        expect(current).toMatchObject({ isWatched: true, positionMs: 10 });
        expect(removed).toEqual([previous]);
    });
});
