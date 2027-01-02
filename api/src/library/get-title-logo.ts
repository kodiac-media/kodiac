import { Language, TranslatedField } from "./entities/library.enums";
import type { TitleTranslation } from "./entities/title-translation.entity";

type Translation = Pick<TitleTranslation, "language" | "name" | "logoPath" | "logoAspectRatio" | "isLogoLocked" | "lockedFields">;

interface LogoOfTitle {
    /** Language whose translation has the logo */
    language: Language;
    path: string;
    aspectRatio: number;
    isChosen: boolean;
}

/**
 * A logo that was chosen for one language is also used in all others with the same name, so that it does not have to be chosen for each
 * language. A language without a logo uses the one of another language, even if the name there is different.
 */
export function getTitleLogo(translations: Translation[], language: Language): LogoOfTitle | null {
    const find = (wanted: Language) => translations.find((translation) => translation.language === wanted);
    // Without a name, the site shows the English one
    const getName = (translation?: Translation) => translation?.name || find(Language.en)?.name;

    const own = find(language);
    if (own?.isLogoLocked) {
        return toLogo(own, true);
    }

    const others = translations
        .filter((translation) => translation.language !== language)
        // English first, otherwise the result depends on the order in the database
        .sort((a, b) => Number(b.language === Language.en) - Number(a.language === Language.en) || a.language.localeCompare(b.language));
    const chosen = others.find((translation) => translation.isLogoLocked && getName(translation) === getName(own));
    if (chosen) {
        return toLogo(chosen, false);
    }

    // A logo that nobody chose does not show a name that was changed manually
    const hasChangedName = (translation?: Translation) => translation?.lockedFields.includes(TranslatedField.name) ?? false;
    if (hasChangedName(own)) {
        return null;
    }
    const fallback = others.find((translation) => translation.logoPath && (translation.isLogoLocked || !hasChangedName(translation)));
    return (own && toLogo(own, false)) ?? (fallback ? toLogo(fallback, false) : null);
}

function toLogo({ language, logoPath, logoAspectRatio }: Translation, isChosen: boolean): LogoOfTitle | null {
    return logoPath && logoAspectRatio ? { language, path: logoPath, aspectRatio: logoAspectRatio, isChosen } : null;
}
