import { gql } from "@dextinity/site-nextjs";

export const desktopMenuFragment = gql`
    fragment DesktopMenu on PageTreeNode {
        id
        name
        icon
        hideInMenu
        ...PageLink
        childNodes {
            id
            name
            icon
            hideInMenu
            ...PageLink
        }
    }
`;
