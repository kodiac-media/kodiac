import { gql } from "@dextinity/site-nextjs";
import { FooterContentBlock } from "@src/layout/footer/blocks/FooterContentBlock";
import { HeaderContentBlock } from "@src/layout/header/blocks/HeaderContentBlock";
import { SkipLink } from "@src/layout/SkipLink";
import type { VisibilityParam } from "@src/middleware/visibilityRewrite";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { recursivelyLoadBlockData } from "@src/util/recursivelyLoadBlockData";
import { setVisibilityParam } from "@src/util/ServerContext";

import type { GQLPagesLayoutQuery, GQLPagesLayoutQueryVariables } from "./layout.generated";

/** Header and footer around all pages except the player */
export default async function PagesLayout({ children, params }: LayoutProps<"/[visibility]/[language]">) {
    const { visibility, language } = await params;
    setVisibilityParam(visibility as VisibilityParam);

    const graphQLFetch = createGraphQLFetch();
    const { header, footer } = await graphQLFetch<GQLPagesLayoutQuery, GQLPagesLayoutQueryVariables>(gql`
        query PagesLayout {
            header {
                id
                content
            }
            footer {
                id
                content
            }
        }
    `);
    const [headerContent, footerContent] = await Promise.all([
        header && recursivelyLoadBlockData({ blockType: "HeaderContent", blockData: header.content, graphQLFetch, fetch, language }),
        footer && recursivelyLoadBlockData({ blockType: "FooterContent", blockData: footer.content, graphQLFetch, fetch, language }),
    ]);

    return (
        <>
            <SkipLink />
            {headerContent && <HeaderContentBlock data={headerContent} />}
            {children}
            {footerContent && <FooterContentBlock data={footerContent} />}
        </>
    );
}
