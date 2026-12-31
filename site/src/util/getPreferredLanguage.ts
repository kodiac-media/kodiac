/** Returns the first language of the `Accept-Language` header that the site supports, otherwise the first one of the site. */
export function getPreferredLanguage(acceptLanguage: string | null, supportedLanguages: string[]): string {
    const preferences = (acceptLanguage ?? "")
        .split(",")
        .map((entry) => {
            const [tag, ...parameters] = entry.trim().toLowerCase().split(";");
            const quality = parameters.map((parameter) => parameter.trim()).find((parameter) => parameter.startsWith("q="));
            return { language: tag.split("-")[0], quality: quality ? Number(quality.substring(2)) : 1 };
        })
        .filter(({ language, quality }) => quality > 0 && supportedLanguages.includes(language))
        .sort((a, b) => b.quality - a.quality);
    return preferences[0]?.language ?? supportedLanguages[0];
}
