import { gql, useQuery } from "@apollo/client";
import {
    FullHeightContent,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    Stack,
    StackMainContent,
    StackPage,
    StackSwitch,
    StackToolbar,
    ToolbarAutomaticTitleItem,
} from "@dextinity/admin";
import { ContentScopeIndicator } from "@dextinity/cms-admin";
import { Typography } from "@mui/material";
import { FormattedMessage } from "react-intl";

import { TitleFiles } from "./TitleFiles";
import { TitleForm } from "./TitleForm";
import { MetadataSourceMissingAlert, TitleMatch } from "./TitleMatch";
import { TitlesGrid } from "./TitlesGrid";
import type { GQLMetadataSourceQuery, GQLMetadataSourceQueryVariables } from "./TitlesPage.generated";
import { TitleToolbar } from "./TitleToolbar";

const metadataSourceQuery = gql`
    query MetadataSource {
        isMetadataSourceConfigured
    }
`;

export function TitlesPage() {
    const { data, error } = useQuery<GQLMetadataSourceQuery, GQLMetadataSourceQueryVariables>(metadataSourceQuery);
    if (error) {
        throw error;
    }

    return (
        <Stack topLevelTitle={<FormattedMessage id="library.titlesPage.title" defaultMessage="Titles" />}>
            <StackSwitch>
                <StackPage name="grid">
                    <StackToolbar scopeIndicator={<ContentScopeIndicator global />}>
                        <ToolbarAutomaticTitleItem />
                    </StackToolbar>
                    {/* `StackMainContent` measures its position only once, so the alert has to be there before it */}
                    {data && (
                        <>
                            {!data.isMetadataSourceConfigured && <MetadataSourceMissingAlert sx={{ margin: 4, marginBottom: 0 }} />}
                            <StackMainContent fullHeight>
                                <TitlesGrid />
                            </StackMainContent>
                        </>
                    )}
                </StackPage>
                <StackPage name="edit" title={<FormattedMessage id="library.titlesPage.edit" defaultMessage="Edit title" />}>
                    {(id) => (
                        <SaveBoundary>
                            <TitleToolbar id={id} />
                            <StackMainContent>
                                <RouterTabs>
                                    <RouterTab
                                        forceRender
                                        path=""
                                        label={<FormattedMessage id="library.titlesPage.details" defaultMessage="Details" />}
                                    >
                                        <TitleForm id={id} />
                                    </RouterTab>
                                    <RouterTab path="/match" label={<FormattedMessage id="library.titlesPage.match" defaultMessage="Assignment" />}>
                                        <TitleMatch id={id} />
                                        <Typography variant="body2" sx={{ marginTop: 4 }}>
                                            <FormattedMessage
                                                id="library.tmdbNotice"
                                                defaultMessage="This product uses the TMDB API but is not endorsed or certified by TMDB."
                                            />
                                        </Typography>
                                    </RouterTab>
                                    <RouterTab path="/files" label={<FormattedMessage id="library.titlesPage.files" defaultMessage="Files" />}>
                                        <FullHeightContent>
                                            <TitleFiles id={id} />
                                        </FullHeightContent>
                                    </RouterTab>
                                </RouterTabs>
                            </StackMainContent>
                        </SaveBoundary>
                    )}
                </StackPage>
            </StackSwitch>
        </Stack>
    );
}
