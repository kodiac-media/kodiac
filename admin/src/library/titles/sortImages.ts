import type { GQLTitleImageType } from "@src/graphql.generated";

/**
 * Posters in the displayed language come first, then English ones. Backgrounds come first without text, because the name is
 * already next to them. Images of the same language keep their order.
 */
export function sortImages<Image extends { language: string | null }>(images: Image[], type: GQLTitleImageType, displayLanguage: string): Image[] {
    const languages = type === "poster" ? [displayLanguage, "en", null] : [null, displayLanguage, "en"];
    const getRank = ({ language }: Image) => (languages.includes(language) ? languages.indexOf(language) : languages.length);
    return [...images].sort((a, b) => getRank(a) - getRank(b));
}
