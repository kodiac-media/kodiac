import { TitleType } from "../entities/library.enums";

/** Reads the ID from `1429`, `tmdb:1429` or the link to an entry of TMDB, which also contains the type. */
export function readMetadataId(text: string): { id: string; type?: TitleType } | null {
    const link = /\bthemoviedb\.org\/(movie|tv)\/(\d{1,9})\b/i.exec(text);
    if (link) {
        return { id: link[2], type: link[1].toLowerCase() === "tv" ? TitleType.series : TitleType.movie };
    }
    const id = /^(?:tmdb(?:id)?\s*[:=-]?\s*)?(\d{1,9})$/i.exec(text.trim())?.[1];
    return id ? { id } : null;
}
