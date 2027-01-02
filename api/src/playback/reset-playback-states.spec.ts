import type { EntityManager } from "@mikro-orm/postgresql";
import { describe, expect, it, vi } from "vitest";

import type { PlaybackState } from "./entities/playback-state.entity";
import { resetPlaybackStates } from "./reset-playback-states";

// The entity needs a database
vi.mock("./entities/playback-state.entity", () => ({ PlaybackState: class {} }));

type State = Pick<PlaybackState, "positionMs" | "durationMs" | "isWatched" | "isDismissed">;

const createState = (positionMs: number, isWatched: boolean): State => ({ positionMs, durationMs: 100, isWatched, isDismissed: false });

async function reset(states: State[]) {
    const remaining = new Set(states);
    const entityManager = {
        find: vi.fn().mockResolvedValue(states),
        remove: (state: State) => remaining.delete(state),
        flush: vi.fn(),
    } as unknown as EntityManager;
    const isReset = await resetPlaybackStates(entityManager, "viewer", "title");
    return { isReset, states: [...remaining] };
}

describe("resetPlaybackStates", () => {
    it("deletes what was not watched to the end", async () => {
        expect(await reset([createState(40, false)])).toEqual({ isReset: true, states: [] });
    });

    it("keeps watched episodes and hides them", async () => {
        const { states } = await reset([createState(95, true), createState(40, false)]);
        expect(states).toEqual([{ positionMs: 95, durationMs: 100, isWatched: true, isDismissed: true }]);
    });

    it("starts again at the beginning if something was watched a second time", async () => {
        const { states } = await reset([createState(40, true)]);
        expect(states).toEqual([{ positionMs: 0, durationMs: 100, isWatched: true, isDismissed: true }]);
    });

    it("returns false if the title was not started", async () => {
        expect(await reset([])).toEqual({ isReset: false, states: [] });
    });
});
