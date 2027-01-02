/** Returns the path of the same page in another language. */
export function replaceLanguage(pathname: string, language: string): string {
    const [, , ...segments] = pathname.split("/");
    return ["", language, ...segments].join("/");
}
