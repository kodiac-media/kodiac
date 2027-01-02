import { ThemeScript } from "@src/layout/ThemeScript";
import { PartlyWhiteLogoFilter } from "@src/title/PartlyWhiteLogoFilter";
import animateBoxInOnScrollStyles from "@src/util/animations/AnimateBoxInOnScroll.module.scss";
import { IntlProvider } from "@src/util/IntlProvider";
import { loadMessages } from "@src/util/loadMessages";
import { getSiteConfig } from "@src/util/siteConfig";
import type { Metadata } from "next";

export default async function Layout({ children, params }: LayoutProps<"/[visibility]/[language]">) {
    const { language: languageParam } = await params;

    let language = languageParam;

    if (!getSiteConfig().languages.includes(language)) {
        language = "en";
    }

    const messages = await loadMessages(language);
    return (
        <html lang={language} suppressHydrationWarning>
            <head>
                <ThemeScript />
                <noscript>
                    <style>{`.${animateBoxInOnScrollStyles.scrollContainer} { opacity: 1; transform: none; transition: none; }`}</style>
                </noscript>
            </head>
            <body>
                <PartlyWhiteLogoFilter />
                <IntlProvider locale={language} messages={messages}>
                    {children}
                </IntlProvider>
            </body>
        </html>
    );
}

export async function generateMetadata(): Promise<Metadata> {
    return {
        metadataBase: new URL(getSiteConfig().url),
    };
}
