import { Language, TranslatedField } from "./entities/library.enums";
import type { TitleTranslation } from "./entities/title-translation.entity";
import { isSameName } from "./metadata/pick-best-match";

type Translation = Pick<TitleTranslation, "language" | "name" | "lockedFields">;

/**
 * Finds the translation whose image shows the name of the title in the language. An image that was chosen for one language is also used
 * in all others with the same name, so that it does not have to be chosen for each language.
 */
export function findImageWithName<T extends Translation>(
    translations: T[],
    language: Language,
    isImageLocked: (translation: T) => boolean,
): { translation: T; isChosen: boolean } | null {
    const find = (wanted: Language) => translations.find((translation) => translation.language === wanted);
    // Without a name, the site shows the English one
    const getName = (translation?: T) => translation?.name || find(Language.en)?.name;

    const own = find(language);
    if (own && isImageLocked(own)) {
        return { translation: own, isChosen: true };
    }

    const chosen = translations
        .filter((translation) => isImageLocked(translation) && isSameName(getName(translation), getName(own)))
        // English first, otherwise the result depends on the order in the database
        .sort((a, b) => Number(b.language === Language.en) - Number(a.language === Language.en) || a.language.localeCompare(b.language))
        .at(0);
    if (chosen) {
        return { translation: chosen, isChosen: false };
    }

    // An image that nobody chose does not show a name that was changed manually
    return own && !own.lockedFields.includes(TranslatedField.name) ? { translation: own, isChosen: false } : null;
}
