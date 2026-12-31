import { EntityManager, type FilterQuery, raw } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";

import { type Language, TranslatedField } from "./entities/library.enums";
import type { Title } from "./entities/title.entity";
import { getOrCreateTranslation } from "./metadata/title-metadata.service";

interface TranslationChange {
    language: Language;
    name?: string | null;
    overview?: string | null;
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
     * Changed texts are locked, so that the metadata source does not overwrite them. Removing a text unlocks it.
     * Returns whether a text was unlocked and has to be loaded from the metadata source.
     */
    updateTranslations(title: Title, changes: TranslationChange[]): boolean {
        let hasUnlockedFields = false;
        for (const change of changes) {
            const translation = getOrCreateTranslation(this.entityManager, title, change.language);
            for (const field of [TranslatedField.name, TranslatedField.overview] as const) {
                const value = change[field]?.trim() || null;
                const isLocked = translation.lockedFields.includes(field);
                if (value && value !== translation[field]) {
                    translation[field] = value;
                    if (!isLocked) {
                        translation.lockedFields = [...translation.lockedFields, field];
                    }
                } else if (!value && isLocked) {
                    translation[field] = null;
                    translation.lockedFields = translation.lockedFields.filter((lockedField) => lockedField !== field);
                    hasUnlockedFields = true;
                }
            }
        }
        return hasUnlockedFields;
    }
}
