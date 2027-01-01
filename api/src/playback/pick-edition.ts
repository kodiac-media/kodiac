import type { PlaybackState } from "./entities/playback-state.entity";

type State = Pick<PlaybackState, "edition">;

/** Returns the edition that the viewer wants to watch. `editions` and `states` start with the preferred ones. */
export function pickEdition(editions: string[], states: State[], requested?: string): string {
    const candidates = [requested, ...states.map(({ edition }) => edition), ...editions];
    return candidates.find((edition) => edition !== undefined && editions.includes(edition)) ?? "";
}

/** If there is only one edition, the progress stays when its name changes, for example because the file was renamed. */
export function pickState<T extends State>(states: T[], edition: string, editions: string[]): T | undefined {
    return states.find((state) => state.edition === edition) ?? (editions.length === 1 ? states.at(0) : undefined);
}
