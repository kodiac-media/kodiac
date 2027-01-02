import type { Language } from "./entities/library.enums";
import type { TitleTranslation } from "./entities/title-translation.entity";
import { findImageWithName } from "./find-image-with-name";

type Translation = Pick<TitleTranslation, "language" | "name" | "logoPath" | "logoAspectRatio" | "isLogoLocked" | "lockedFields">;

interface LogoOfTitle {
    /** Language whose translation has the logo */
    language: Language;
    path: string;
    aspectRatio: number;
    isChosen: boolean;
}

export function getTitleLogo(translations: Translation[], language: Language): LogoOfTitle | null {
    const found = findImageWithName(translations, language, ({ isLogoLocked }) => isLogoLocked);
    if (!found) {
        return null;
    }
    const { language: logoLanguage, logoPath, logoAspectRatio } = found.translation;
    return logoPath && logoAspectRatio ? { language: logoLanguage, path: logoPath, aspectRatio: logoAspectRatio, isChosen: found.isChosen } : null;
}
