import dextinityConfig from "./dextinity-config.json";
import { environment } from "./environment";
import type { PublicSiteConfig } from "./site-configs";

/** Dextinity requires this config for every block, although there is no DAM. */
export const unusedDamConfig = { uploadsMaxFileSize: 0, allowedImageAspectRatios: [], maxSrcResolution: 0 };

export function createConfig() {
    const environmentVariables = {} as Record<(typeof environment)[number], string>;
    for (const variableName of environment) {
        const externalVariableName = `EXTERNAL__${variableName}__`;

        if (externalVariableName in window) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            environmentVariables[variableName] = (window as any)[externalVariableName];
        } else {
            console.warn(`External variable ${externalVariableName} not set"`);
        }
    }
    return {
        ...dextinityConfig,
        dam: unusedDamConfig,
        apiUrl: environmentVariables.API_URL,
        adminUrl: environmentVariables.ADMIN_URL,
        previewUrl: environmentVariables.PREVIEW_URL,
        siteConfigs: JSON.parse(atob(environmentVariables.PUBLIC_SITE_CONFIGS)) as PublicSiteConfig[],
        buildDate: environmentVariables.BUILD_DATE,
        buildNumber: environmentVariables.BUILD_NUMBER,
        commitSha: environmentVariables.COMMIT_SHA,
    };
}
