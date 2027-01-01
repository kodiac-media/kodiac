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
    useStoredState,
} from "@dextinity/admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router-dom";

import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { EpisodePage } from "./EpisodePage";
import { episodeTileFragment } from "./EpisodeTiles";
import { mediaFileFragment, MediaFiles } from "./MediaFiles";
import { SeasonList } from "./SeasonList";
import { seasonPosterFragment } from "./SeasonPosterDialog";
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
                ...MediaFileDetails
            }
            seasons {
                id
                number
                ...SeasonPosterImages
                episodes {
                    ...EpisodeTile
                }
            }
        }
    }
    ${titleHeadFragment}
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
    // Stays selected while an episode is open and after a reload
    const [seasonId, setSeasonId] = useStoredState<string | null>(`selectedSeason-${id}`, null, window.sessionStorage);

    const pageTitle = title ? getFullName(title) : intl.formatMessage({ id: "library.titlePage.title", defaultMessage: "Title" });

    // `StackSwitch` is also rendered while loading, see `LibraryPage`
    return (
        <StackPageTitle title={pageTitle}>
            <StackSwitch>
                <StackPage name="overview">
                    {title ? (
                        <TitleOverview
                            title={title}
                            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
                            onReload={refetch}
                            seasonId={seasonId}
                            onSelectSeason={setSeasonId}
                        />
                    ) : (
                        <>
                            <PageHeader title={pageTitle} />
                            <StackMainContent fullHeight={Boolean(error)}>
                                {error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading behavior="fillPageHeight" />}
                            </StackMainContent>
                        </>
                    )}
                </StackPage>
                {/* The key resets the form when the user goes to the next episode */}
                <StackPage name="episode">{(episodeId) => <EpisodePage key={episodeId} id={episodeId} onSeasonShown={setSeasonId} />}</StackPage>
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
    seasonId: string | null;
    onSelectSeason: (id: string) => void;
}

function TitleOverview({ title, isMetadataSourceConfigured, onReload, seasonId, onSelectSeason }: TitleOverviewProps) {
    const isDetailsTab = useLocation().pathname.endsWith(DETAILS_PATH);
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
                <TitleHead title={title} onChangeImages={() => setIsChangingImages(true)} />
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
                        {isMovie ? (
                            <MediaFiles files={title.files} />
                        ) : (
                            <SeasonList titleName={title.name} seasons={title.seasons} selectedId={seasonId} onSelect={onSelectSeason} />
                        )}
                    </RouterTab>
                    <RouterTab forceRender path={DETAILS_PATH} label={<FormattedMessage id="library.titlePage.details" defaultMessage="Details" />}>
                        <TitleForm id={title.id} />
                    </RouterTab>
                </RouterTabs>
            </StackMainContent>
            {isChangingImages && <TitleImagesDialog title={title} onClose={() => setIsChangingImages(false)} />}
            {isMatching && <TitleMatchDialog title={title} onClose={() => setIsMatching(false)} onMatched={onReload} />}
        </SaveBoundary>
    );
}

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
