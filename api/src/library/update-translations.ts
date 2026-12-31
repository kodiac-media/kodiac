import { type Language, TranslatedField } from "./entities/library.enums";
import { lock, unlock } from "./locked-fields";

interface Translation {
    name?: string | null;
    overview?: string | null;
    lockedFields: TranslatedField[];
}

export interface TranslationChange {
    language: Language;
    name?: string | null;
    overview?: string | null;
}

/**
 * Changed texts are locked, so that the metadata source does not overwrite them. Clearing a text unlocks it.
 * Returns whether a text was unlocked and has to be loaded from the metadata source.
 */
export function updateTranslations(getTranslation: (language: Language) => Translation, changes: TranslationChange[]): boolean {
    let hasUnlockedFields = false;
    for (const change of changes) {
        const translation = getTranslation(change.language);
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

/** Sets the texts of the metadata source, except for locked ones. */
export function applyTranslation(translation: Translation, { name, overview }: { name: string | null; overview: string | null }): void {
    if (!translation.lockedFields.includes(TranslatedField.name)) {
        translation.name = name;
    }
    if (!translation.lockedFields.includes(TranslatedField.overview)) {
        translation.overview = overview;
    }
}
