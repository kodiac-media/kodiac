import { SitePreviewProvider } from "@dextinity/site-nextjs";
import { getSiteConfig } from "@src/util/siteConfig";
import { SiteConfigProvider } from "@src/util/SiteConfigProvider";
import { draftMode } from "next/headers";

export default async function SiteLayout({ children }: LayoutProps<"/[visibility]">) {
    const siteConfig = getSiteConfig();
    const isDraftModeEnabled = (await draftMode()).isEnabled;

    return (
        <SiteConfigProvider siteConfig={siteConfig}>
            {isDraftModeEnabled ? <SitePreviewProvider>{children}</SitePreviewProvider> : children}
        </SiteConfigProvider>
    );
}
