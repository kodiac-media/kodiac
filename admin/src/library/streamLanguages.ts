/** Files use different codes for the same language, for example `ger` and `deu`. Returns `de` for both. */
export function normalizeLanguages(codes: string[]): string[] {
    return [...new Set(codes.map(normalizeLanguage))].filter((code) => code !== "und");
}

export function getLanguageName(code: string, displayLanguage: string): string {
    try {
        return new Intl.DisplayNames(displayLanguage, { type: "language" }).of(code) ?? code;
    } catch {
        return code;
    }
}

function normalizeLanguage(code: string): string {
    try {
        return Intl.getCanonicalLocales(code)[0] ?? code;
    } catch {
        // Files can contain any text as their language
        return code;
    }
}
