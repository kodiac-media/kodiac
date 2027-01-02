import { gql } from "@apollo/client";
import type { DependencyInterface } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

import { HeaderContentBlock } from "./blocks/HeaderContentBlock";
import type { GQLHeaderDependencyQuery, GQLHeaderDependencyQueryVariables } from "./Header.generated";

/** Links from the usages of a page or an asset to the block in the header */
export const Header: DependencyInterface = {
    displayName: <FormattedMessage id="menu.header" defaultMessage="Header" />,
    resolvePath: async ({ jsonPath, apolloClient }) => {
        const { data } = await apolloClient.query<GQLHeaderDependencyQuery, GQLHeaderDependencyQueryVariables>({
            query: gql`
                query HeaderDependency {
                    header {
                        id
                        content
                    }
                }
            `,
        });
        const blockPath = jsonPath?.substring("root.".length);
        return data.header && blockPath
            ? `/pages/header/${HeaderContentBlock.resolveDependencyPath(HeaderContentBlock.input2State({ isSticky: undefined, ...data.header.content }), blockPath)}`
            : "/pages/header";
    },
};
