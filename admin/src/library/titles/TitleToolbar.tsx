import { gql, useMutation, useQuery } from "@apollo/client";
import { Button, SaveBoundarySaveButton, StackPageTitle } from "@dextinity/admin";
import { Reload } from "@dextinity/admin-icons";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { PageHeader } from "@src/common/PageHeader";
import { FormattedMessage } from "react-intl";

import { MetadataStatusChip } from "../enums/MetadataStatusChip";
import { refreshTitleMutation } from "./titleMetadata";
import type { GQLRefreshTitleMutation, GQLRefreshTitleMutationVariables } from "./titleMetadata.generated";
import type { GQLTitleToolbarQuery, GQLTitleToolbarQueryVariables } from "./TitleToolbar.generated";

const titleToolbarQuery = gql`
    query TitleToolbar($id: ID!, $language: Language!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            name(language: $language)
            year
            metadataStatus
        }
    }
`;

export function TitleToolbar({ id }: { id: string }) {
    const { language } = useAdminLanguage();
    const { data } = useQuery<GQLTitleToolbarQuery, GQLTitleToolbarQueryVariables>(titleToolbarQuery, { variables: { id, language } });
    const [refresh, { loading }] = useMutation<GQLRefreshTitleMutation, GQLRefreshTitleMutationVariables>(refreshTitleMutation, {
        variables: { id, language },
        refetchQueries: ["TitleFiles"],
    });
    const title = data?.title;
    const name = title?.year ? `${title.name} (${title.year})` : title?.name;

    return (
        <StackPageTitle title={name}>
            <PageHeader
                title={name}
                status={title && <MetadataStatusChip value={title.metadataStatus} />}
                actions={
                    <>
                        {data?.isMetadataSourceConfigured && (
                            <Button variant="secondary" startIcon={<Reload />} disabled={loading} onClick={() => refresh()}>
                                <FormattedMessage id="library.titleToolbar.refresh" defaultMessage="Reload metadata" />
                            </Button>
                        )}
                        <SaveBoundarySaveButton />
                    </>
                }
            />
        </StackPageTitle>
    );
}
