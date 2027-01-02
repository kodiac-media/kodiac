import type { GQLPageTreeNodeIcon } from "@src/graphql.generated";
import type { GQLPageLinkFragment } from "@src/layout/header/PageLink.fragment.generated";

import { createExternalLink } from "./blockFixtures";

type PageTreeNode = GQLPageLinkFragment & { id: string; name: string; icon: GQLPageTreeNodeIcon | null; hideInMenu: boolean };
export type PageTreeNodeWithChildren = PageTreeNode & { childNodes: PageTreeNode[] };

function createPageNode(name: string, path: string): PageTreeNode {
    return { id: path, name, icon: null, hideInMenu: false, path, documentType: "Page", document: { __typename: "Page" } };
}

function createLinkNode(name: string, targetUrl: string): PageTreeNode {
    return {
        id: targetUrl,
        name,
        icon: null,
        hideInMenu: false,
        path: `/${name.toLowerCase()}`,
        documentType: "Link",

        document: { __typename: "Link", content: createExternalLink(targetUrl) },
    };
}

export const navigationNodes: PageTreeNodeWithChildren[] = [
    { ...createPageNode("Home", "/"), childNodes: [] },
    {
        ...createPageNode("Products", "/products"),
        childNodes: [createPageNode("Product A", "/products/product-a"), createPageNode("Product B", "/products/product-b")],
    },
    {
        ...createPageNode("About us", "/about-us"),
        childNodes: [createPageNode("Team", "/about-us/team"), createPageNode("Careers", "/about-us/careers")],
    },
    { ...createLinkNode("Blog", "https://www.dextinity.com"), childNodes: [] },
];
