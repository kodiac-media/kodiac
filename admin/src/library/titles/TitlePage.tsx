import { gql, useQuery } from "@apollo/client";
import {
    Alert,
    Button,
    Loading,
    LocalErrorScopeApolloContext,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    SaveBoundarySaveButton,
    StackMainContent,
    StackPageTitle,
} from "@dextinity/admin";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { useState } from "react";
import { FormattedMessage } from "react-intl";
import { useLocation } from "react-router-dom";

import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { episodeFileFragment, EpisodeFiles } from "./EpisodeFiles";
import { movieFileFragment, MovieFiles } from "./MovieFiles";
import { TitleActionsMenu } from "./TitleActionsMenu";
import { TitleForm } from "./TitleForm";
import { TitleHead, titleHeadFragment } from "./TitleHead";
import { TitleImagesDialog } from "./TitleImagesDialog";
import { TitleMatchDialog } from "./TitleMatchDialog";
import type { GQLTitlePageQuery, GQLTitlePageQueryVariables } from "./TitlePage.generated";
import { hasMetadataProblem } from "./TitleStatusHint";
import { useRefreshTitle } from "./useRefreshTitle";

const DETAILS_PATH = "/details";

const titlePageQuery = gql`
    query TitlePage($id: ID!, $language: Language!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            name(language: $language)
            year
            metadataStatus
            metadataLoadedAt
            ...TitleHead
            files {
                ...MovieFile
            }
            seasons {
                id
                number
                episodes {
                    id
                    number
                    name(language: $language)
                    files {
                        ...EpisodeFile
                    }
                }
            }
        }
    }
    ${titleHeadFragment}
    ${movieFileFragment}
    ${episodeFileFragment}
`;

export function TitlePage({ id }: { id: string }) {
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLTitlePageQuery, GQLTitlePageQueryVariables>(titlePageQuery, {
        variables: { id, language },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
    });
    const isDetailsTab = useLocation().pathname.endsWith(DETAILS_PATH);
    const refreshTitle = useRefreshTitle({ onRefreshed: refetch });
    const [isChangingImages, setIsChangingImages] = useState(false);
    const [isMatching, setIsMatching] = useState(false);

    const title = data?.title;
    if (!title) {
        return (
            <StackPageTitle title={<FormattedMessage id="library.titlePage.title" defaultMessage="Title" />}>
                <PageHeader title={<FormattedMessage id="library.titlePage.title" defaultMessage="Title" />} />
                <StackMainContent>
                    {error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading behavior="fillPageHeight" />}
                </StackMainContent>
            </StackPageTitle>
        );
    }

    const isMovie = title.type === "movie";
    const fullName = title.year ? `${title.name} (${title.year})` : title.name;
    const refresh = data.isMetadataSourceConfigured ? () => refreshTitle(title) : undefined;

    return (
        <StackPageTitle title={fullName}>
            <SaveBoundary>
                <PageHeader
                    title={fullName}
                    actions={
                        <>
                            <TitleActionsMenu
                                hasLabel
                                onChangeImages={() => setIsChangingImages(true)}
                                onMatch={() => setIsMatching(true)}
                                onRefresh={refresh}
                            />
                            {isDetailsTab && <SaveBoundarySaveButton />}
                        </>
                    }
                />
                <StackMainContent>
                    {hasMetadataProblem(title.metadataStatus) &&
                        (refresh ? (
                            <MetadataProblemAlert
                                isNotFound={title.metadataStatus === "notFound"}
                                onMatch={() => setIsMatching(true)}
                                onRefresh={refresh}
                            />
                        ) : (
                            <MetadataSourceMissingAlert sx={{ marginBottom: 4 }} />
                        ))}
                    <TitleHead title={title} language={language} onChangeImages={() => setIsChangingImages(true)} />
                    <TabsArea>
                        <RouterTabs>
                            <RouterTab
                                path=""
                                label={
                                    isMovie ? (
                                        <FormattedMessage id="library.title.files" defaultMessage="Files" />
                                    ) : (
                                        <FormattedMessage id="library.title.episodes" defaultMessage="Episodes" />
                                    )
                                }
                            >
                                {isMovie ? <MovieFiles files={title.files} /> : <EpisodeFiles seasons={title.seasons} />}
                            </RouterTab>
                            <RouterTab
                                forceRender
                                path={DETAILS_PATH}
                                label={<FormattedMessage id="library.titlePage.details" defaultMessage="Details" />}
                            >
                                <TitleForm id={id} />
                            </RouterTab>
                        </RouterTabs>
                    </TabsArea>
                </StackMainContent>
                {isChangingImages && <TitleImagesDialog title={title} onClose={() => setIsChangingImages(false)} />}
                {isMatching && <TitleMatchDialog title={title} onClose={() => setIsMatching(false)} onMatched={refetch} />}
            </SaveBoundary>
        </StackPageTitle>
    );
}

// Files and forms at the end of the page can be scrolled up from the edge of the window
const TabsArea = styled("div")({
    paddingBottom: "25vh",
});

interface MetadataProblemAlertProps {
    isNotFound: boolean;
    onMatch: () => void;
    onRefresh: () => void;
}

function MetadataProblemAlert({ isNotFound, onMatch, onRefresh }: MetadataProblemAlertProps) {
    return isNotFound ? (
        <Alert
            severity="warning"
            sx={{ marginBottom: 4 }}
            action={
                <Button variant="textDark" onClick={onMatch}>
                    <FormattedMessage id="library.titlePage.assign" defaultMessage="Assign" />
                </Button>
            }
        >
            <FormattedMessage
                id="library.titlePage.notFound"
                defaultMessage="TMDB has no matching entry. Texts and images are loaded after the title is assigned by hand."
            />
        </Alert>
    ) : (
        <Alert
            severity="error"
            sx={{ marginBottom: 4 }}
            action={
                <Button variant="textDark" onClick={onRefresh}>
                    <FormattedMessage id="library.titlePage.retry" defaultMessage="Retry" />
                </Button>
            }
        >
            <FormattedMessage id="library.titlePage.failed" defaultMessage="The metadata could not be loaded from TMDB." />
        </Alert>
    );
}
