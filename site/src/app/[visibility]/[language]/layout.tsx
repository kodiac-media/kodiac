import { gql } from "@dextinity/site-nextjs";
import { Header } from "@src/layout/header/Header";
import { headerFragment } from "@src/layout/header/Header.fragment";
import animateBoxInOnScrollStyles from "@src/util/animations/AnimateBoxInOnScroll.module.scss";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { IntlProvider } from "@src/util/IntlProvider";
import { loadMessages } from "@src/util/loadMessages";
import { getSiteConfig } from "@src/util/siteConfig";
import type { Metadata } from "next";

import type { GQLLayoutQuery, GQLLayoutQueryVariables } from "./layout.generated";

export default async function Layout({ children, params }: LayoutProps<"/[visibility]/[language]">) {
    const { language: languageParam } = await params;

    let language = languageParam;

    if (!getSiteConfig().languages.includes(language)) {
        language = "en";
    }

    const graphQLFetch = createGraphQLFetch();

    const { header } = await graphQLFetch<GQLLayoutQuery, GQLLayoutQueryVariables>(gql`
        query Layout {
            header: mainMenu {
                ...Header
            }
        }
        ${headerFragment}
    `);

    const messages = await loadMessages(language);
    return (
        <html lang={language}>
            <head>
                <noscript>
                    <style>{`.${animateBoxInOnScrollStyles.scrollContainer} { opacity: 1; transform: none; transition: none; }`}</style>
                </noscript>
            </head>
            <body>
                <IntlProvider locale={language} messages={messages}>
                    <Header header={header} />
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
