import { gql } from "@apollo/client";
import type { DependencyInterface } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

import { FooterContentBlock } from "./blocks/FooterContentBlock";
import type { GQLFooterDependencyQuery, GQLFooterDependencyQueryVariables } from "./Footer.generated";

/** Links from the usages of a page or an asset to the block in the footer */
export const Footer: DependencyInterface = {
    displayName: <FormattedMessage id="menu.footer" defaultMessage="Footer" />,
    resolvePath: async ({ jsonPath, apolloClient }) => {
        const { data } = await apolloClient.query<GQLFooterDependencyQuery, GQLFooterDependencyQueryVariables>({
            query: gql`
                query FooterDependency {
                    footer {
                        id
                        content
                    }
                }
            `,
        });
        const blockPath = jsonPath?.substring("root.".length);
        return data.footer && blockPath
            ? `/pages/footer/${FooterContentBlock.resolveDependencyPath(FooterContentBlock.input2State(data.footer.content), blockPath)}`
            : "/pages/footer";
    },
};
