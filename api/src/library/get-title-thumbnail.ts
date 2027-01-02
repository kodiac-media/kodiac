import type { Language } from "./entities/library.enums";
import type { TitleTranslation } from "./entities/title-translation.entity";
import { findImageWithName } from "./find-image-with-name";

type Translation = Pick<TitleTranslation, "language" | "name" | "thumbnailPath" | "isThumbnailLocked" | "lockedFields">;

interface ThumbnailOfTitle {
    /** Language whose translation has the thumbnail */
    language: Language;
    path: string;
    isChosen: boolean;
}

export function getTitleThumbnail(translations: Translation[], language: Language): ThumbnailOfTitle | null {
    const found = findImageWithName(translations, language, ({ isThumbnailLocked }) => isThumbnailLocked);
    if (!found?.translation.thumbnailPath) {
        return null;
    }
    return { language: found.translation.language, path: found.translation.thumbnailPath, isChosen: found.isChosen };
}
