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
    StackPage,
    StackPageTitle,
    StackSwitch,
    useStackApi,
} from "@dextinity/admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router-dom";

import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { EpisodePage } from "./EpisodePage";
import { episodeTileFragment } from "./EpisodeTiles";
import { FileProblems, fileProblemsFragment } from "./FileProblems";
import { mediaFileFragment, MediaFiles } from "./MediaFiles";
import { NotFoundReason, notFoundReasonFragment } from "./NotFoundReason";
import { SeasonList } from "./SeasonList";
import { SeasonPage } from "./SeasonPage";
import { seasonPosterFragment } from "./SeasonPosterDialog";
import { TitleActionsMenu } from "./TitleActionsMenu";
import { TitleForm } from "./TitleForm";
import { TitleHead, titleHeadFragment } from "./TitleHead";
import { TitleImagesDialog } from "./TitleImagesDialog";
import { TitleMatchDialog } from "./TitleMatchDialog";
import type { GQLTitlePageQuery, GQLTitlePageQueryVariables } from "./TitlePage.generated";
import { hasMetadataProblem } from "./TitleStatusHint";
import { useIgnoreFileProblems } from "./useIgnoreFileProblems";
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
            ...NotFoundReason
            ...FileProblems
            files {
                ...MediaFileDetails
            }
            seasons(includeMissing: true) {
                id
                number
                episodeCount
                missingEpisodeCount
                year
                ...SeasonPosterImages
                episodes(includeMissing: true, isOnePerFile: true) {
                    ...EpisodeTile
                }
            }
        }
    }
    ${titleHeadFragment}
    ${notFoundReasonFragment}
    ${fileProblemsFragment}
    ${mediaFileFragment}
    ${episodeTileFragment}
    ${seasonPosterFragment}
`;

export function TitlePage({ id }: { id: string }) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLTitlePageQuery, GQLTitlePageQueryVariables>(titlePageQuery, {
        variables: { id, language },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
    });
    const title = data?.title;

    const pageTitle = title ? getFullName(title) : intl.formatMessage({ id: "library.titlePage.title", defaultMessage: "Title" });

    // `StackSwitch` is also rendered while loading, see `LibraryPage`
    return (
        <StackPageTitle title={pageTitle}>
            <StackSwitch>
                <StackPage name="overview">
                    {title ? (
                        <TitleOverview title={title} isMetadataSourceConfigured={data.isMetadataSourceConfigured} onReload={refetch} />
                    ) : (
                        <>
                            <PageHeader title={pageTitle} />
                            <StackMainContent>
                                <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                            </StackMainContent>
                        </>
                    )}
                </StackPage>
                <StackPage name="season">{(seasonId) => <SeasonPage key={seasonId} id={seasonId} />}</StackPage>
                {/* Opened from here if there is only one season. The key resets the form when the user goes to the next episode */}
                <StackPage name="episode">{(episodeId) => <EpisodePage key={episodeId} id={episodeId} />}</StackPage>
            </StackSwitch>
        </StackPageTitle>
    );
}

type Title = GQLTitlePageQuery["title"];

function getFullName({ name, year }: Title): string {
    return year ? `${name} (${year})` : name;
}

interface TitleOverviewProps {
    title: Title;
    isMetadataSourceConfigured: boolean;
    onReload: () => void;
}

function TitleOverview({ title, isMetadataSourceConfigured, onReload }: TitleOverviewProps) {
    const stackApi = useStackApi();
    const isDetailsTab = useLocation().pathname.endsWith(DETAILS_PATH);
    const ignoreFileProblems = useIgnoreFileProblems();
    const refreshTitle = useRefreshTitle({ onRefreshed: onReload });
    const [isChangingImages, setIsChangingImages] = useState(false);
    const [isMatching, setIsMatching] = useState(false);

    const isMovie = title.type === "movie";
    const refresh = isMetadataSourceConfigured ? () => refreshTitle(title) : undefined;

    return (
        <SaveBoundary>
            <PageHeader
                title={getFullName(title)}
                actions={
                    <>
                        <TitleActionsMenu
                            hasLabel
                            onChangeImages={() => setIsChangingImages(true)}
                            onMatch={() => setIsMatching(true)}
                            onRefresh={refresh}
                            onShowFileProblems={
                                title.fileProblems.some(({ isIgnored }) => isIgnored) ? () => ignoreFileProblems(title, false) : undefined
                            }
                        />
                        {isDetailsTab && <SaveBoundarySaveButton />}
                    </>
                }
            />
            <StackMainContent>
                {hasMetadataProblem(title.metadataStatus) &&
                    (refresh ? (
                        <MetadataProblemAlert title={title} onMatch={() => setIsMatching(true)} onRefresh={refresh} />
                    ) : (
                        <MetadataSourceMissingAlert sx={{ marginBottom: 4 }} />
                    ))}
                <FileProblems title={title} onIgnore={() => ignoreFileProblems(title, true)} />
                <TitleHead title={title} onChangeImages={() => setIsChangingImages(true)} />
                <RouterTabs>
                    <RouterTab
                        path=""
                        label={
                            isMovie ? (
                                <FormattedMessage id="library.title.files" defaultMessage="Files" />
                            ) : title.seasons.length > 1 ? (
                                <FormattedMessage id="library.title.seasons" defaultMessage="Seasons" />
                            ) : (
                                <FormattedMessage id="library.title.episodes" defaultMessage="Episodes" />
                            )
                        }
                    >
                        {isMovie ? <MediaFiles files={title.files} hasEditions /> : <SeasonList titleName={title.name} seasons={title.seasons} />}
                    </RouterTab>
                    <RouterTab forceRender path={DETAILS_PATH} label={<FormattedMessage id="library.titlePage.details" defaultMessage="Details" />}>
                        <TitleForm id={title.id} />
                    </RouterTab>
                </RouterTabs>
            </StackMainContent>
            {isChangingImages && <TitleImagesDialog title={title} onClose={() => setIsChangingImages(false)} />}
            {isMatching && (
                <TitleMatchDialog title={title} onClose={() => setIsMatching(false)} onMatched={onReload} onMoved={() => stackApi?.goBack()} />
            )}
        </SaveBoundary>
    );
}

interface MetadataProblemAlertProps {
    title: Title;
    onMatch: () => void;
    onRefresh: () => void;
}

function MetadataProblemAlert({ title, onMatch, onRefresh }: MetadataProblemAlertProps) {
    return title.metadataStatus === "notFound" ? (
        <Alert
            severity="warning"
            sx={{ marginBottom: 4 }}
            action={
                <Button variant="textDark" onClick={onMatch}>
                    <FormattedMessage id="library.titlePage.assign" defaultMessage="Assign" />
                </Button>
            }
        >
            <NotFoundReason title={title} />{" "}
            <FormattedMessage id="library.titlePage.notFound" defaultMessage="Texts and images are loaded after the title is assigned by hand." />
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
