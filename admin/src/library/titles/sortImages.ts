import type { ImageFormat } from "../ImageOptions";

/**
 * Posters, thumbnails and logos in the displayed language come first, then English ones. Backgrounds come first without text, because the name is
 * already next to them. Images of the same language keep their order.
 */
export function sortImages<Image extends { language: string | null }>(images: Image[], type: ImageFormat, displayLanguage: string): Image[] {
    const languages = type === "backdrop" ? [null, displayLanguage, "en"] : [displayLanguage, "en", null];
    const getRank = ({ language }: Image) => (languages.includes(language) ? languages.indexOf(language) : languages.length);
    return [...images].sort((a, b) => getRank(a) - getRank(b));
}
