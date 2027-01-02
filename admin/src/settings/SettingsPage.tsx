import { gql, useQuery } from "@apollo/client";
import {
    Loading,
    LocalErrorScopeApolloContext,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    SaveBoundarySaveButton,
    Stack,
    StackMainContent,
} from "@dextinity/admin";
import { styled } from "@mui/material/styles";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { FormattedMessage } from "react-intl";

import { GeneralSettingsForm, generalSettingsFragment } from "./GeneralSettingsForm";
import { MetadataSettingsForm, metadataSettingsFragment } from "./MetadataSettingsForm";
import { RatingSettingsForm, ratingSettingsFragment } from "./RatingSettingsForm";
import type { GQLSettingsPageQuery, GQLSettingsPageQueryVariables } from "./SettingsPage.generated";
import { TranscodingSettingsForm, transcodingSettingsFragment } from "./TranscodingSettingsForm";

const settingsPageQuery = gql`
    query SettingsPage {
        generalSettings {
            ...GeneralSettingsForm
        }
        metadataSettings {
            ...MetadataSettingsForm
        }
        ratingSettings {
            ...RatingSettingsForm
        }
        transcodingSettings {
            ...TranscodingSettingsForm
        }
    }
    ${generalSettingsFragment}
    ${metadataSettingsFragment}
    ${ratingSettingsFragment}
    ${transcodingSettingsFragment}
`;

export function SettingsPage() {
    const { data, error, refetch } = useQuery<GQLSettingsPageQuery, GQLSettingsPageQueryVariables>(settingsPageQuery, {
        context: LocalErrorScopeApolloContext,
    });

    return (
        <Stack topLevelTitle={<FormattedMessage id="menu.settings" defaultMessage="Settings" />}>
            <SaveBoundary>
                <PageHeader
                    isTopLevel
                    title={<FormattedMessage id="menu.settings" defaultMessage="Settings" />}
                    actions={<SaveBoundarySaveButton />}
                />
                <StackMainContent>
                    {data ? (
                        // All tabs stay mounted, because the save button also saves the changes of the others
                        <RouterTabs>
                            <RouterTab forceRender path="" label={<FormattedMessage id="settings.tab.general" defaultMessage="General settings" />}>
                                <GeneralSettingsForm settings={data.generalSettings} />
                            </RouterTab>
                            <RouterTab
                                forceRender
                                path="/metadata"
                                label={<FormattedMessage id="settings.tab.metadata" defaultMessage="Metadata and ratings" />}
                            >
                                <Sections>
                                    <MetadataSettingsForm settings={data.metadataSettings} />
                                    <RatingSettingsForm settings={data.ratingSettings} />
                                </Sections>
                            </RouterTab>
                            <RouterTab
                                forceRender
                                path="/transcoding"
                                label={<FormattedMessage id="settings.tab.transcoding" defaultMessage="Transcoding" />}
                            >
                                <TranscodingSettingsForm settings={data.transcodingSettings} />
                            </RouterTab>
                        </RouterTabs>
                    ) : (
                        <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                    )}
                </StackMainContent>
            </SaveBoundary>
        </Stack>
    );
}

const Sections = styled("div")(({ theme }) => ({
    display: "grid",
    gap: theme.spacing(4),
}));
