import { previewParams } from "@dextinity/site-nextjs/server";
import type { PublicSiteConfig } from "@src/site-configs";

export function getHostByHeaders(headers: Headers) {
    const host = headers.get("x-forwarded-host") ?? headers.get("host");
    if (!host) {
        throw new Error("Could not evaluate host");
    }
    return host;
}

/** Whether requests to this host are answered. Within the site preview, this applies to every host. */
export async function isSiteHost(host: string) {
    if (await previewParams({ skipDraftModeCheck: true })) {
        return true;
    }
    const { domains } = getSiteConfig();
    return domains.main === host || domains.preliminary === host;
}

let siteConfig: PublicSiteConfig | undefined;
export function getSiteConfig(): PublicSiteConfig {
    if (!siteConfig) {
        const json = process.env.PUBLIC_SITE_CONFIGS;
        if (!json) {
            throw new Error("process.env.PUBLIC_SITE_CONFIGS must be set.");
        }
        // Dextinity expects a list, Kodiac has only one site
        [siteConfig] = JSON.parse(atob(json)) as [PublicSiteConfig];
    }
    return siteConfig;
}
