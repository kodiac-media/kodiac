import type { BaseSiteConfig, ExtractPublicSiteConfig } from "@dextinity/cli";

export interface SiteConfig extends BaseSiteConfig {
    preloginPassword?: string;
    public: {
        languages: string[];
    };
}

export type PublicSiteConfig = ExtractPublicSiteConfig<SiteConfig>;
