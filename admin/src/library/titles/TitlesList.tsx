import { gql, useQuery } from "@apollo/client";
import { Button, LocalErrorScopeApolloContext, useBufferedRowCount, useStoredState } from "@dextinity/admin";
import { Reset, Video } from "@dextinity/admin-icons";
import { Paper } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { EmptyState } from "@src/common/EmptyState";
import { QueryError } from "@src/common/QueryError";
import type { GQLLibraryType } from "@src/graphql.generated";
import { type ReactNode, useEffect, useState } from "react";
import { FormattedMessage } from "react-intl";

import { TitleImagesDialog } from "./TitleImagesDialog";
import { TitleMatchDialog } from "./TitleMatchDialog";
import { TitlesCatalog } from "./TitlesCatalog";
import type { GQLTitlesListItemFragment, GQLTitlesListQuery, GQLTitlesListQueryVariables } from "./TitlesList.generated";
import { TitlesPagination } from "./TitlesPagination";
import { TitlesTable } from "./TitlesTable";
import { TitlesToolbar, type TitlesView } from "./TitlesToolbar";
import { useRefreshTitle } from "./useRefreshTitle";
import { emptyTitlesFilter, type TitlesListState, useTitlesListState } from "./useTitlesListState";

const POLL_INTERVAL_MS = 2000;

const titlesListQuery = gql`
    query TitlesList(
        $offset: Int!
        $limit: Int!
        $sort: [TitleSort!]!
        $search: String
        $filter: TitleFilter
        $qualities: [VideoQuality!]
        $genres: [Genre!]
        $hasMissingEpisodes: Boolean
        $language: Language!
    ) {
        isMetadataSourceConfigured
        titles(
            offset: $offset
            limit: $limit
            sort: $sort
            search: $search
            filter: $filter
            qualities: $qualities
            genres: $genres
            hasMissingEpisodes: $hasMissingEpisodes
            language: $language
        ) {
            nodes {
                ...TitlesListItem
            }
            totalCount
        }
    }
    fragment TitlesListItem on Title {
        id
        name(language: $language)
        type
        year
        metadataStatus
        metadataLoadedAt
        createdAt
        smallPosterUrl: posterUrl(width: 96)
        posterUrl(width: 320)
        genres
        episodeCount
        missingEpisodeCount
        fileSummary {
            count
            size
            quality
            dynamicRange
            audioLanguages
        }
    }
`;

export interface TitlesViewProps {
    libraryType: GQLLibraryType;
    titles: GQLTitlesListItemFragment[];
    loading: boolean;
    state: TitlesListState;
    onChange: (change: Partial<TitlesListState>) => void;
    emptyState: ReactNode;
    /** Without it, titles cannot be reloaded because the metadata source is not set up */
    onRefresh?: (title: GQLTitlesListItemFragment) => void;
    onChangeImages: (title: GQLTitlesListItemFragment) => void;
    onMatch: (title: GQLTitlesListItemFragment) => void;
}

interface TitlesListProps {
    libraryId: string;
    libraryType: GQLLibraryType;
    isScanning: boolean;
}

export function TitlesList({ libraryId, libraryType, isScanning }: TitlesListProps) {
    const { language } = useAdminLanguage();
    const [view, setView] = useStoredState<TitlesView>("TitlesListView", "catalog");
    const [state, changeState] = useTitlesListState();
    const [titleToChangeImages, setTitleToChangeImages] = useState<GQLTitlesListItemFragment>();
    const [titleToMatch, setTitleToMatch] = useState<GQLTitlesListItemFragment>();

    const { search, filter, sort, page, pageSize } = state;
    const { quality, genre, metadataStatus, type, episodes } = filter;
    const { data, previousData, loading, error, refetch } = useQuery<GQLTitlesListQuery, GQLTitlesListQueryVariables>(titlesListQuery, {
        variables: {
            filter: {
                library: { equal: libraryId },
                ...(metadataStatus.length > 0 && { metadataStatus: { isAnyOf: metadataStatus } }),
                ...(type.length > 0 && { type: { isAnyOf: type } }),
            },
            search: search.trim() || undefined,
            qualities: quality.length > 0 ? quality : undefined,
            genres: genre.length > 0 ? genre : undefined,
            hasMissingEpisodes: episodes.includes("missing") || undefined,
            language,
            sort: [{ field: sort.field, direction: sort.direction === "asc" ? "ASC" : "DESC" }],
            offset: page * pageSize,
            limit: pageSize,
        },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
        pollInterval: isScanning ? POLL_INTERVAL_MS : 0,
    });
    useEffect(() => {
        if (!isScanning) {
            refetch().catch(() => {
                // Shown with `error`
            });
        }
    }, [isScanning, refetch]);
    const totalCount = useBufferedRowCount(data?.titles.totalCount) ?? 0;
    const refreshTitle = useRefreshTitle({ onRefreshed: refetch });

    const hasFilter = Boolean(search.trim()) || Object.values(filter).some((values) => values.length > 0);
    const visibleData = data ?? previousData;
    const viewProps: TitlesViewProps = {
        libraryType,
        titles: visibleData?.titles.nodes ?? [],
        loading: loading && !isScanning,
        state,
        onChange: changeState,
        emptyState: hasFilter ? <NoResults onReset={() => changeState({ search: "", filter: emptyTitlesFilter })} /> : <NoTitles />,
        onRefresh: visibleData?.isMetadataSourceConfigured ? refreshTitle : undefined,
        onChangeImages: setTitleToChangeImages,
        onMatch: setTitleToMatch,
    };

    return (
        <Root variant="outlined">
            <TitlesToolbar libraryId={libraryId} libraryType={libraryType} state={state} onChange={changeState} view={view} onViewChange={setView} />
            <Content>
                {error ? (
                    <QueryError error={error} onRetry={() => refetch()} />
                ) : view === "table" ? (
                    <TitlesTable {...viewProps} />
                ) : (
                    <TitlesCatalog {...viewProps} />
                )}
            </Content>
            {totalCount > 0 && <TitlesPagination totalCount={totalCount} state={state} onChange={changeState} />}
            {titleToChangeImages && <TitleImagesDialog title={titleToChangeImages} onClose={() => setTitleToChangeImages(undefined)} />}
            {titleToMatch && <TitleMatchDialog title={titleToMatch} onClose={() => setTitleToMatch(undefined)} onMatched={refetch} />}
        </Root>
    );
}

function NoTitles() {
    return (
        <EmptyState
            icon={<Video />}
            title={<FormattedMessage id="library.titlesList.empty.title" defaultMessage="No media yet" />}
            description={
                <FormattedMessage
                    id="library.titlesList.empty.description"
                    defaultMessage="Videos appear here after they are copied into a folder of the library and scanned."
                />
            }
        />
    );
}

function NoResults({ onReset }: { onReset: () => void }) {
    return (
        <EmptyState
            icon={<Video />}
            title={<FormattedMessage id="library.titlesList.noResults.title" defaultMessage="Nothing found" />}
            description={
                <FormattedMessage id="library.titlesList.noResults.description" defaultMessage="No title matches the search and the filter." />
            }
            action={
                <Button variant="outlined" startIcon={<Reset />} onClick={onReset}>
                    <FormattedMessage id="library.titlesList.noResults.reset" defaultMessage="Reset search and filter" />
                </Button>
            }
        />
    );
}

const Root = styled(Paper)({
    display: "flex",
    flexDirection: "column",
    height: "100%",
    minHeight: 400,
});

const Content = styled("div")({
    flex: 1,
    minHeight: 0,
});
