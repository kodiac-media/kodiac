import type { PublicSiteConfig, SiteConfig } from "@src/site-configs.d";
import { SiteConfigProvider } from "@src/util/SiteConfigProvider";
import type { Decorator, Loader } from "@storybook/nextjs-vite";

import getSiteConfigs from "../../../site-configs/site-configs";

// The CLI exports only the types of this transformation, so `dextinity inject-site-configs` and this have to stay in sync.
function toPublicSiteConfig({ public: publicConfig, ...siteConfig }: SiteConfig): PublicSiteConfig {
    const domain = siteConfig.domains.preliminary ?? siteConfig.domains.main;

    return {
        ...publicConfig,
        name: siteConfig.name,
        domains: siteConfig.domains,
        preloginEnabled: siteConfig.preloginEnabled || false,
        url: domain.includes("localhost") ? `http://${domain}` : `https://${domain}`,
    };
}

export const loadPublicSiteConfig: Loader = async () => ({
    // Asserted because site-configs/ resolves @dextinity/cli from the root node_modules, which the Site lint doesn't install.
    publicSiteConfig: toPublicSiteConfig(((await getSiteConfigs()) as SiteConfig[])[0]),
});

// Components such as Breadcrumbs and ContactFormBlock read the site config, so stories need one.
export const SiteConfigProviderDecorator: Decorator = (Story, { loaded }) => (
    <SiteConfigProvider siteConfig={loaded.publicSiteConfig as PublicSiteConfig}>
        <Story />
    </SiteConfigProvider>
);
