import { gql } from "@dextinity/site-nextjs";
import type { DamFileDownloadLinkBlockData, ExternalLinkBlockData, InternalLinkBlockData } from "@src/blocks.generated";
import type { DocumentProps } from "@src/documents";
import { createSitePath } from "@src/util/createSitePath";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import type { GQLLinkRedirectQuery, GQLLinkRedirectQueryVariables } from "./Link.generated";

const linkRedirectQuery = gql`
    query LinkRedirect($id: ID!) {
        pageTreeNode(id: $id) {
            document {
                __typename
                ... on Link {
                    content
                }
            }
        }
    }
`;

export async function Link({ pageTreeNodeId, language }: DocumentProps): Promise<JSX.Element> {
    const graphqlFetch = createGraphQLFetch();

    const { pageTreeNode } = await graphqlFetch<GQLLinkRedirectQuery, GQLLinkRedirectQueryVariables>(linkRedirectQuery, {
        id: pageTreeNodeId,
    });

    if (pageTreeNode?.document?.__typename === "Link") {
        const content = pageTreeNode.document.content;

        if (content.block?.type === "internal") {
            const path = (content.block.props as InternalLinkBlockData).targetPage?.path;
            if (path) {
                redirect(createSitePath({ language, path }));
            }
        }

        if (content.block?.type === "external") {
            const link = (content.block.props as ExternalLinkBlockData).targetUrl;
            if (link) {
                redirect(link);
            }
        }

        if (content.block?.type === "damFileDownload") {
            const link = (content.block.props as DamFileDownloadLinkBlockData).file?.fileUrl.replace("/download", "");
            if (link) {
                redirect(link);
            }
        }
    }

    notFound();
}
