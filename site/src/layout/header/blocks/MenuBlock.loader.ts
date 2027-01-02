import { type BlockLoaderOptions, gql } from "@dextinity/site-nextjs";
import type { MenuBlockData } from "@src/blocks.generated";
import { desktopMenuFragment } from "@src/layout/header/DesktopMenu.fragment";
import { mobileMenuFragment } from "@src/layout/header/MobileMenu.fragment";
import { pageLinkFragment } from "@src/layout/header/PageLink.fragment";

import type { GQLMainMenuQuery, GQLMainMenuQueryVariables, GQLMenuNodeFragment } from "./MenuBlock.loader.generated";

const menuNodeFragment = gql`
    fragment MenuNode on PageTreeNode {
        ...DesktopMenu
        ...MobileMenu
    }
    ${pageLinkFragment}
    ${desktopMenuFragment}
    ${mobileMenuFragment}
`;

/** The API already leaves out hidden pages on the first level, but not below. */
export async function loadMenu({ graphQLFetch }: BlockLoaderOptions<MenuBlockData>): Promise<GQLMenuNodeFragment[]> {
    const { mainMenu } = await graphQLFetch<GQLMainMenuQuery, GQLMainMenuQueryVariables>(gql`
        query MainMenu {
            mainMenu {
                ...MenuNode
            }
        }
        ${menuNodeFragment}
    `);
    return mainMenu.map((node) => ({ ...node, childNodes: node.childNodes.filter(({ hideInMenu }) => !hideInMenu) }));
}
