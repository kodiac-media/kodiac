import { ThemeScript } from "@src/layout/ThemeScript";
import { PartlyWhiteLogoFilter } from "@src/title/PartlyWhiteLogoFilter";
import { IntlProvider } from "@src/util/IntlProvider";
import { loadMessages } from "@src/util/loadMessages";
import { getSiteConfig } from "@src/util/siteConfig";
import { SiteConfigProvider } from "@src/util/SiteConfigProvider";

export default async function Page({ children, params }: LayoutProps<"/block-preview/[language]">) {
    const { language } = await params;
    const messages = await loadMessages(language);
    return (
        <html lang={language} suppressHydrationWarning>
            <head>
                <ThemeScript />
            </head>
            <body>
                <PartlyWhiteLogoFilter />
                <IntlProvider locale={language} messages={messages}>
                    <SiteConfigProvider siteConfig={getSiteConfig()}>{children}</SiteConfigProvider>
                </IntlProvider>
            </body>
        </html>
    );
}
