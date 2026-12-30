import { gql, useMutation, useQuery } from "@apollo/client";
import {
    Button,
    FillSpace,
    SaveBoundarySaveButton,
    StackPageTitle,
    StackToolbar,
    ToolbarActions,
    ToolbarBackButton,
    ToolbarItem,
} from "@dextinity/admin";
import { Reload } from "@dextinity/admin-icons";
import { ContentScopeIndicator } from "@dextinity/cms-admin";
import { Typography } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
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
            <StackToolbar scopeIndicator={<ContentScopeIndicator global />}>
                <ToolbarBackButton />
                <ToolbarItem>
                    <Typography variant="h5">{name}</Typography>
                </ToolbarItem>
                {title && (
                    <ToolbarItem>
                        <MetadataStatusChip value={title.metadataStatus} />
                    </ToolbarItem>
                )}
                <FillSpace />
                <ToolbarActions>
                    {data?.isMetadataSourceConfigured && (
                        <Button variant="secondary" startIcon={<Reload />} disabled={loading} onClick={() => refresh()}>
                            <FormattedMessage id="library.titleToolbar.refresh" defaultMessage="Reload metadata" />
                        </Button>
                    )}
                    <SaveBoundarySaveButton />
                </ToolbarActions>
            </StackToolbar>
        </StackPageTitle>
    );
}
