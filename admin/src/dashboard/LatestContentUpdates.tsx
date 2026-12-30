import { gql, useQuery } from "@apollo/client";
import { LatestContentUpdatesDashboardWidget, useContentScope } from "@dextinity/cms-admin";
import type { GQLLatestContentUpdatesQueryVariables } from "@src/dashboard/LatestContentUpdates.generated";
import dextinityConfig from "@src/dextinity-config.json";
import { categoryToUrlParam } from "@src/pageTree/pageTreeCategories";

import type { GQLLatestContentUpdatesQuery } from "./LatestContentUpdates.generated";

export const LatestContentUpdates = () => {
    const { match } = useContentScope();
    const { data, loading } = useQuery<GQLLatestContentUpdatesQuery, GQLLatestContentUpdatesQueryVariables>(latestContentUpdatesQuery, {
        variables: { scope: dextinityConfig.contentScope },
    });

    const rows = data?.paginatedPageTreeNodes.nodes.map((node) => ({
        ...node,
        editUrl: `${match.url}/pages/pagetree/${categoryToUrlParam(node.category)}/${node.id}/edit`,
    }));

    return <LatestContentUpdatesDashboardWidget rows={rows} loading={loading} />;
};

const latestContentUpdatesQuery = gql`
    query LatestContentUpdates($scope: PageTreeNodeScopeInput!) {
        paginatedPageTreeNodes(offset: 0, limit: 5, scope: $scope, sort: [{ field: updatedAt, direction: DESC }]) {
            nodes {
                id
                updatedAt
                name
                path
                category
            }
            totalCount
        }
    }
`;
