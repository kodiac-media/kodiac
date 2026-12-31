import { EntityManager, type FilterQuery, raw } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { isDeepStrictEqual as isEqual } from "util";

import { type Genre, type Language, TitleField, TranslatedField } from "./entities/library.enums";
import type { Title } from "./entities/title.entity";
import { getOrCreateTranslation } from "./metadata/title-metadata.service";

interface TranslationChange {
    language: Language;
    name?: string | null;
    overview?: string | null;
}

interface TitleChange {
    translations: TranslationChange[];
    genres: Genre[];
    year?: number | null;
    sortName?: string | null;
}

@Injectable()
export class TitleService {
    constructor(private readonly entityManager: EntityManager) {}

    /** Finds titles that contain every word in any language. Ignores accents, punctuation and upper and lower case. */
    getSearchQuery(search: string): FilterQuery<Title> {
        const words = search.split(/\s+/).filter(Boolean);
        return {
            $and: words.map((word) => {
                const contains = (column: string) => ({
                    [raw((alias) => `"searchKey"(${alias}."${column}") like '%' || "searchKey"(?) || '%'`, [word])]: [],
                });
                return { $or: [contains("detectedName"), contains("originalName"), { translations: { $some: contains("name") } }] };
            }),
        };
    }

    /**
     * Changed fields are locked, so that the metadata source does not overwrite them. Clearing a field unlocks it.
     * Returns whether a field was unlocked and has to be loaded from the metadata source.
     */
    update(title: Title, { translations, genres, year, sortName }: TitleChange): boolean {
        title.sortName = sortName?.trim() || null;
        const unlocked = [this.updateGenres(title, genres), this.updateYear(title, year ?? null), this.updateTranslations(title, translations)];
        return unlocked.includes(true);
    }

    private updateGenres(title: Title, genres: Genre[]): boolean {
        if (genres.length > 0) {
            if (!isEqual(genres.toSorted(), title.genres.toSorted())) {
                title.genres = genres;
                title.lockedFields = lock(title.lockedFields, TitleField.genres);
            }
            return false;
        }
        if (!title.lockedFields.includes(TitleField.genres)) {
            return false;
        }
        title.genres = [];
        title.lockedFields = unlock(title.lockedFields, TitleField.genres);
        return true;
    }

    private updateYear(title: Title, year: number | null): boolean {
        if (year !== null) {
            if (year !== title.year) {
                title.year = year;
                title.lockedFields = lock(title.lockedFields, TitleField.year);
            }
            return false;
        }
        if (!title.lockedFields.includes(TitleField.year)) {
            return false;
        }
        title.year = title.detectedYear;
        title.lockedFields = unlock(title.lockedFields, TitleField.year);
        return true;
    }

    private updateTranslations(title: Title, changes: TranslationChange[]): boolean {
        let hasUnlockedFields = false;
        for (const change of changes) {
            const translation = getOrCreateTranslation(this.entityManager, title, change.language);
            for (const field of [TranslatedField.name, TranslatedField.overview] as const) {
                const value = change[field]?.trim() || null;
                if (value && value !== translation[field]) {
                    translation[field] = value;
                    translation.lockedFields = lock(translation.lockedFields, field);
                } else if (!value && translation.lockedFields.includes(field)) {
                    translation[field] = null;
                    translation.lockedFields = unlock(translation.lockedFields, field);
                    hasUnlockedFields = true;
                }
            }
        }
        return hasUnlockedFields;
    }
}

function lock<Field>(lockedFields: Field[], field: Field): Field[] {
    return [...new Set([...lockedFields, field])];
}

function unlock<Field>(lockedFields: Field[], field: Field): Field[] {
    return lockedFields.filter((lockedField) => lockedField !== field);
}
