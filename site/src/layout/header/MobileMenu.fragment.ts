import { gql } from "@dextinity/site-nextjs";

export const mobileMenuFragment = gql`
    fragment MobileMenu on PageTreeNode {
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
