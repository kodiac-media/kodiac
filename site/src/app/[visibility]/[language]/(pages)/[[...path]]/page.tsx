export const dynamic = "error";

import { gql } from "@dextinity/site-nextjs";
import type { ExternalLinkBlockData, InternalLinkBlockData, RedirectsLinkBlockData } from "@src/blocks.generated";
import dextinityConfig from "@src/dextinity-config.json";
import { documentTypes } from "@src/documents";
import type { VisibilityParam } from "@src/middleware/visibilityRewrite";
import { createSitePath } from "@src/util/createSitePath";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { setVisibilityParam } from "@src/util/ServerContext";
import { getSiteConfig } from "@src/util/siteConfig";
import type { Metadata, ResolvingMetadata } from "next";
import { notFound, redirect } from "next/navigation";

import type { GQLDocumentTypeQuery, GQLDocumentTypeQueryVariables } from "./page.generated";

const documentTypeQuery = gql`
    query DocumentType(
        $skipPage: Boolean!
        $path: String!
        $redirectSource: String!
        $pageTreeScope: PageTreeNodeScopeInput!
        $redirectScope: RedirectScopeInput!
    ) {
        pageTreeNodeByPath(path: $path, scope: $pageTreeScope) @skip(if: $skipPage) {
            id
            documentType
        }
        redirectBySource(source: $redirectSource, sourceType: path, scope: $redirectScope) {
            target
        }
    }
`;

async function fetchPageTreeNode(params: PageProps<"/[visibility]/[language]/[[...path]]">["params"]) {
    const { language, path: pathParam } = await params;

    // Redirects apply to all languages.
    // If the language param isn't a valid language, it may still be the first segment of a redirect source.
    // In that case we skip resolving page and only check if the path is a redirect source.
    const skipPage = !getSiteConfig().languages.includes(language);

    const path = `/${(pathParam ?? []).join("/")}`;
    const graphQLFetch = createGraphQLFetch();

    return graphQLFetch<GQLDocumentTypeQuery, GQLDocumentTypeQueryVariables>(
        documentTypeQuery,
        {
            skipPage,
            path,
            redirectSource: `/${language}${path !== "/" ? path : ""}`,
            pageTreeScope: dextinityConfig.contentScope,
            redirectScope: dextinityConfig.contentScope,
        },
        { method: "GET" }, //for request memoization
    );
}

export default async function Page({ params }: PageProps<"/[visibility]/[language]/[[...path]]">) {
    const { visibility, language } = await params;
    setVisibilityParam(visibility as VisibilityParam);

    const data = await fetchPageTreeNode(params);

    if (!data.pageTreeNodeByPath?.documentType) {
        if (data.redirectBySource?.target) {
            const target = data.redirectBySource?.target as RedirectsLinkBlockData;
            let destination: string | undefined;
            if (target.block !== undefined) {
                switch (target.block.type) {
                    case "internal": {
                        const internalLink = target.block.props as InternalLinkBlockData;
                        if (internalLink.targetPage) {
                            destination = createSitePath({ language, path: internalLink.targetPage.path });
                        }
                        break;
                    }
                    case "external":
                        destination = (target.block.props as ExternalLinkBlockData).targetUrl;
                        break;
                }
            }
            if (destination) {
                redirect(destination);
            }
        }
        notFound();
    }

    const pageTreeNodeId = data.pageTreeNodeByPath.id;

    const props = {
        pageTreeNodeId,
        language,
    };

    const { component: Component } = documentTypes[data.pageTreeNodeByPath.documentType];

    return <Component {...props} />;
}

export async function generateMetadata({ params }: PageProps<"/[visibility]/[language]/[[...path]]">, parent: ResolvingMetadata): Promise<Metadata> {
    const { language } = await params;
    const data = await fetchPageTreeNode(params);

    if (!data.pageTreeNodeByPath?.documentType) {
        return {};
    }

    const pageTreeNodeId = data.pageTreeNodeByPath.id;

    const props = {
        pageTreeNodeId,
        language,
    };
    const { generateMetadata } = documentTypes[data.pageTreeNodeByPath.documentType];
    if (!generateMetadata) {
        return {};
    }

    return generateMetadata(props, parent);
}

export async function generateStaticParams() {
    return [];
}
