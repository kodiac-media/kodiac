import { generateImageUrl, gql, JsonLd } from "@dextinity/site-nextjs";
import type { PageContentBlockData } from "@src/blocks.generated";
import type { DocumentProps } from "@src/documents";
import { LibraryOverview } from "@src/library/LibraryOverview";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { recursivelyLoadBlockData } from "@src/util/recursivelyLoadBlockData";
import { getSiteConfig } from "@src/util/siteConfig";
import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import type { Thing, WithContext } from "schema-dts";

import { PageContentBlock } from "./blocks/PageContentBlock";
import { StageBlock } from "./blocks/StageBlock";
import type { GQLPageQuery, GQLPageQueryVariables } from "./Page.generated";

const pageQuery = gql`
    query Page($pageTreeNodeId: ID!) {
        pageContent: pageTreeNode(id: $pageTreeNodeId) {
            id
            name
            path
            document {
                __typename
                ... on Page {
                    content
                    seo
                    stage
                }
            }
        }
    }
`;

async function fetchData(pageTreeNodeId: string) {
    const graphQLFetch = createGraphQLFetch();

    const props = await graphQLFetch<GQLPageQuery, GQLPageQueryVariables>(
        pageQuery,
        {
            pageTreeNodeId,
        },
        { method: "GET" }, //for request memoization
    );

    if (!props.pageContent) {
        throw new Error("Could not load page content");
    }
    const document = props.pageContent.document;
    if (!document) {
        return null;
    }
    if (document.__typename != "Page") {
        throw new Error(`invalid document type, expected Page, got ${document.__typename}`);
    }

    return {
        ...props,
        pageContent: {
            ...props.pageContent,
            document,
        },
    };
}

export async function generateMetadata({ pageTreeNodeId, language }: DocumentProps, parent: ResolvingMetadata): Promise<Metadata> {
    const data = await fetchData(pageTreeNodeId);
    const siteConfig = getSiteConfig();

    const document = data?.pageContent?.document;
    if (!document) {
        return {};
    }

    const siteUrl = siteConfig.url;
    const canonicalUrl = (document.seo.canonicalUrl || `${siteUrl}/${language}${data.pageContent.path}`).replace(/\/$/, ""); // Remove trailing slash for "home"

    // TODO move into library
    return {
        title: document.seo.htmlTitle || data.pageContent.name,
        description: document.seo.metaDescription,
        openGraph: {
            title: document.seo.openGraphTitle,
            description: document.seo.openGraphDescription,
            type: "website",
            url: canonicalUrl,
            images: document.seo.openGraphImage.block?.urlTemplate
                ? generateImageUrl({ src: document.seo.openGraphImage.block?.urlTemplate, width: 1200 }, 1200 / 630)
                : undefined,
        },
        robots: {
            index: !document.seo.noIndex,
        },
        alternates: {
            canonical: canonicalUrl,
            languages: document.seo.alternativeLinks.reduce(
                (acc, link) => {
                    if (link.code && link.url) {
                        acc[link.code] = link.url;
                    }
                    return acc;
                },
                { [language]: canonicalUrl } as Record<string, string>,
            ),
        },
    };
}

export async function Page({ pageTreeNodeId, language }: DocumentProps) {
    const graphQLFetch = createGraphQLFetch();

    const data = await fetchData(pageTreeNodeId);
    const document = data?.pageContent?.document;
    if (!document) {
        // no document attached to page
        notFound(); //no return needed
    }
    if (document.__typename != "Page") {
        throw new Error(`invalid document type`);
    }

    [document.content, document.seo, document.stage] = await Promise.all([
        recursivelyLoadBlockData({
            blockType: "PageContent",
            blockData: document.content,
            graphQLFetch,
            fetch,
            language,
        }),
        recursivelyLoadBlockData({
            blockType: "Seo",
            blockData: document.seo,
            graphQLFetch,
            fetch,
            language,
        }),
        recursivelyLoadBlockData({
            blockType: "Stage",
            blockData: document.stage,
            graphQLFetch,
            fetch,
            language,
        }),
    ]);

    const hasRows = (document.content as PageContentBlockData).blocks.some(({ type, visible }) => type === "titleRow" && visible);

    let structuredData: WithContext<Thing> | undefined;
    if (document.seo.structuredData && document.seo.structuredData.length > 0) {
        try {
            structuredData = JSON.parse(document.seo.structuredData) as WithContext<Thing>;
        } catch (error) {
            // CMS-supplied JSON-LD is invalid; skip emitting it rather than crashing the page.
            console.error(`Invalid JSON-LD in seo.structuredData for page ${data.pageContent.id}:`, error);
        }
    }

    return (
        <>
            {structuredData && <JsonLd<Thing> data={structuredData} />}
            {/* ID is used for skip link */}
            <main id="mainContent">
                <StageBlock data={document.stage} />
                <PageContentBlock data={document.content} />
                {/* Rows replace the overview of the start page */}
                {!hasRows && <LibraryOverview path={data.pageContent.path} language={language} />}
            </main>
        </>
    );
}
