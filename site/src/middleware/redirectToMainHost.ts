import { gql } from "@dextinity/site-nextjs";
import type { ExternalLinkBlockData, InternalLinkBlockData, RedirectsLinkBlockData } from "@src/blocks.generated";
import dextinityConfig from "@src/dextinity-config.json";
import { createSitePath } from "@src/util/createSitePath";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { getHostByHeaders, getSiteConfig, isSiteHost } from "@src/util/siteConfig";
import { type NextRequest, NextResponse } from "next/server";

import { memoryCache } from "./cache";
import type { CustomMiddleware } from "./chain";
import type { GQLDomainRedirectsQuery, GQLDomainRedirectsQueryVariables } from "./redirectToMainHost.generated";

const domainRedirectsQuery = gql`
    query DomainRedirects($scope: RedirectScopeInput!, $filter: RedirectFilter, $offset: Int, $limit: Int) {
        paginatedRedirects(scope: $scope, filter: $filter, offset: $offset, limit: $limit) {
            nodes {
                id
                source
                target
                sourceType
            }
            totalCount
        }
    }
`;

type Redirect = GQLDomainRedirectsQuery["paginatedRedirects"]["nodes"][number];

async function fetchDomainRedirects() {
    return memoryCache.wrap("domainRedirects", async () => {
        const graphQLFetch = createGraphQLFetch();
        const limit = 50;

        let allNodes: Redirect[] = [];
        let totalCount = 0;
        let currentCount = 0;
        do {
            const data = await graphQLFetch<GQLDomainRedirectsQuery, GQLDomainRedirectsQueryVariables>(domainRedirectsQuery, {
                scope: dextinityConfig.contentScope,
                filter: { sourceType: { equal: "domain" }, active: { equal: true } },
                offset: currentCount,
                limit,
            });
            const nodes = data?.paginatedRedirects?.nodes ?? [];
            totalCount = data?.paginatedRedirects?.totalCount ?? 0;
            currentCount += nodes.length;
            allNodes = allNodes.concat(nodes);
        } while (currentCount < totalCount);
        return allNodes;
    });
}

function normalizeHost(value: string): string {
    return value.replace(/^https?:\/\//, "");
}

const normalizeDomain = (host: string) => (host.startsWith("www.") ? host.substring(4) : host);

function isAdditionalHost(host: string): boolean {
    const { main, additional = [], pattern } = getSiteConfig().domains;
    // The main domain is included for the non-www redirect
    if ([main, ...additional].map(normalizeDomain).includes(normalizeDomain(host))) {
        return true;
    }
    return pattern ? new RegExp(pattern).test(host) : false;
}

function getRedirectTargetUrl(block: RedirectsLinkBlockData["block"]): string | undefined {
    if (!block) {
        return undefined;
    }
    const siteConfig = getSiteConfig();
    const targetBaseUrl = `https://${siteConfig.domains.main}`;
    switch (block.type) {
        case "internal": {
            const internalLink = block.props as InternalLinkBlockData;
            if (internalLink.targetPage) {
                return `${targetBaseUrl}${createSitePath({
                    path: internalLink.targetPage.path,
                    language: siteConfig.languages[0],
                })}`;
            }
            break;
        }
        case "external":
            return (block.props as ExternalLinkBlockData).targetUrl;
    }
    return undefined;
}

/**
 * When http host isn't siteConfig.domains.main (instead .pattern or .additional match), redirect to main host.
 * Before that, the domain redirects from the admin (sourceType="domain") apply, even for hosts that aren't in the site config.
 */
export function withRedirectToMainHostMiddleware(middleware: CustomMiddleware) {
    return async (request: NextRequest) => {
        const host = getHostByHeaders(request.headers);

        if (await isSiteHost(host)) {
            return middleware(request);
        }

        const domainRedirects = await fetchDomainRedirects();
        const redirect = domainRedirects.find((redirect) => normalizeHost(redirect.source) === normalizeHost(host));
        const destination = redirect && getRedirectTargetUrl((redirect.target as RedirectsLinkBlockData).block);
        if (destination) {
            if (normalizeHost(new URL(destination).host) === normalizeHost(host)) {
                throw new Error(`Redirect loop detected: ${host} -> ${destination}`);
            }
            return NextResponse.redirect(destination, { status: 301 });
        }

        if (isAdditionalHost(host)) {
            const mainHost = getSiteConfig().domains.main;
            if (normalizeHost(mainHost) === normalizeHost(host)) {
                throw new Error(`Redirect loop detected: main host ${mainHost} equals current host`);
            }
            return NextResponse.redirect(`https://${mainHost}${request.nextUrl.pathname}${request.nextUrl.search}`, { status: 301 });
        }

        return NextResponse.json({ error: `Cannot resolve domain: ${host}` }, { status: 404 });
    };
}
