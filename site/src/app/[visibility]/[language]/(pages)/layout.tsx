import { gql } from "@dextinity/site-nextjs";
import { HeaderContentBlock } from "@src/layout/header/blocks/HeaderContentBlock";
import { SkipLink } from "@src/layout/SkipLink";
import type { VisibilityParam } from "@src/middleware/visibilityRewrite";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { recursivelyLoadBlockData } from "@src/util/recursivelyLoadBlockData";
import { setVisibilityParam } from "@src/util/ServerContext";

import type { GQLPagesLayoutQuery, GQLPagesLayoutQueryVariables } from "./layout.generated";

/** Header around all pages except the player */
export default async function PagesLayout({ children, params }: LayoutProps<"/[visibility]/[language]">) {
    const { visibility, language } = await params;
    setVisibilityParam(visibility as VisibilityParam);

    const graphQLFetch = createGraphQLFetch();
    const { header } = await graphQLFetch<GQLPagesLayoutQuery, GQLPagesLayoutQueryVariables>(gql`
        query PagesLayout {
            header {
                id
                content
            }
        }
    `);
    const headerContent =
        header && (await recursivelyLoadBlockData({ blockType: "HeaderContent", blockData: header.content, graphQLFetch, fetch, language }));

    return (
        <>
            <SkipLink />
            {headerContent && <HeaderContentBlock data={headerContent} />}
            {children}
        </>
    );
}
