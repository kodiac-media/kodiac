import { gql, useQuery } from "@apollo/client";
import { Loading, LocalErrorScopeApolloContext, SaveBoundary, SaveBoundarySaveButton, Stack, StackMainContent } from "@dextinity/admin";
import { styled } from "@mui/material/styles";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { FormattedMessage } from "react-intl";

import { AnimeSettingsForm, animeSettingsFragment } from "./AnimeSettingsForm";
import { GeneralSettingsForm, generalSettingsFragment } from "./GeneralSettingsForm";
import { MetadataSettingsForm, metadataSettingsFragment } from "./MetadataSettingsForm";
import { RatingSettingsForm, ratingSettingsFragment } from "./RatingSettingsForm";
import type { GQLSettingsPageQuery, GQLSettingsPageQueryVariables } from "./SettingsPage.generated";

const settingsPageQuery = gql`
    query SettingsPage {
        generalSettings {
            ...GeneralSettingsForm
        }
        metadataSettings {
            ...MetadataSettingsForm
        }
        animeSettings {
            ...AnimeSettingsForm
        }
        ratingSettings {
            ...RatingSettingsForm
        }
    }
    ${generalSettingsFragment}
    ${metadataSettingsFragment}
    ${animeSettingsFragment}
    ${ratingSettingsFragment}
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
                        <Sections>
                            <GeneralSettingsForm settings={data.generalSettings} />
                            <MetadataSettingsForm settings={data.metadataSettings} />
                            <AnimeSettingsForm settings={data.animeSettings} />
                            <RatingSettingsForm settings={data.ratingSettings} />
                        </Sections>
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
