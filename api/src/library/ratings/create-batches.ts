import type { TitleType } from "../entities/library.enums";

export interface OutdatedTitle {
    type: TitleType;
    imdbId: string;
    /** Has never been requested */
    isNew: boolean;
    name: string;
}

interface Batch {
    type: TitleType;
    titles: OutdatedTitle[];
}

/** One request can only contain titles of the same type. The type of the first waiting title comes next, so that no type has to wait for all of the other. */
export function createBatches(titles: OutdatedTitle[], size: number): Batch[] {
    const batches: Batch[] = [];
    let waiting = titles;
    while (waiting.length > 0) {
        const [{ type, isNew }] = waiting;
        const batch = new Set(waiting.filter((title) => title.type === type && title.isNew === isNew).slice(0, size));
        batches.push({ type, titles: [...batch] });
        waiting = waiting.filter((title) => !batch.has(title));
    }
    return batches;
}
