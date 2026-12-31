import { gql } from "@dextinity/site-nextjs";
import { Header } from "@src/layout/header/Header";
import { headerFragment } from "@src/layout/header/Header.fragment";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import type { PropsWithChildren } from "react";

import type { GQLLayoutQuery, GQLLayoutQueryVariables } from "./layout.generated";

/** Layout of all pages except the player */
export default async function PagesLayout({ children }: PropsWithChildren) {
    const graphQLFetch = createGraphQLFetch();

    const { header } = await graphQLFetch<GQLLayoutQuery, GQLLayoutQueryVariables>(gql`
        query Layout {
            header: mainMenu {
                ...Header
            }
        }
        ${headerFragment}
    `);

    return (
        <>
            <Header header={header} />
            {children}
        </>
    );
}
