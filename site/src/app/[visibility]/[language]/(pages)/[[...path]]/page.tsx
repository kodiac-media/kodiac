export const dynamic = "error";

import { gql } from "@dextinity/site-nextjs";
import type { ExternalLinkBlockData, InternalLinkBlockData, RedirectsLinkBlockData } from "@src/blocks.generated";
import dextinityConfig from "@src/dextinity-config.json";
import { documentTypes } from "@src/documents";
import type { VisibilityParam } from "@src/middleware/pageRewrite";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { setVisibilityParam } from "@src/util/ServerContext";
import type { Metadata, ResolvingMetadata } from "next";
import { notFound, redirect } from "next/navigation";

import type { GQLDocumentTypeQuery, GQLDocumentTypeQueryVariables } from "./page.generated";

const documentTypeQuery = gql`
    query DocumentType($path: String!, $redirectSource: String!, $pageTreeScope: PageTreeNodeScopeInput!, $redirectScope: RedirectScopeInput!) {
        pageTreeNodeByPath(path: $path, scope: $pageTreeScope) {
            id
            documentType
        }
        redirectBySource(source: $redirectSource, sourceType: path, scope: $redirectScope) {
            target
        }
    }
`;

async function fetchPageTreeNode(params: PageProps<"/[visibility]/[language]/[[...path]]">["params"]) {
    const { path: pathParam } = await params;
    const path = `/${(pathParam ?? []).join("/")}`;
    const graphQLFetch = createGraphQLFetch();

    return graphQLFetch<GQLDocumentTypeQuery, GQLDocumentTypeQueryVariables>(
        documentTypeQuery,
        {
            path,
            redirectSource: path,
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
                            destination = internalLink.targetPage.path;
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
