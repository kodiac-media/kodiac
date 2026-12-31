interface CreateSitePathOptions {
    path: string;
    language: string;
}

/**
 * Creates a Site path from the provided options.
 *
 * @return {string} The resolved URL: /{language}/path
 */
export const createSitePath = ({ path, language }: CreateSitePathOptions): string => {
    if (!path.startsWith("/")) {
        throw new Error("Path must start with a `/`.");
    }

    return `/${language}${path}`;
};
