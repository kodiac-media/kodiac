import { gql, type QueryResult, useQuery } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";

import type { TitlesListState } from "./useTitlesListState";
import type { GQLTitlesListQuery, GQLTitlesListQueryVariables } from "./useTitlesQuery.generated";

const POLL_INTERVAL_MS = 2000;

export const titlesListQuery = gql`
    query TitlesList(
        $offset: Int!
        $limit: Int!
        $sort: [TitleSort!]!
        $search: String
        $filter: TitleFilter
        $qualities: [VideoQuality!]
        $genres: [Genre!]
        $hasMissingEpisodes: Boolean
        $hasFileProblems: Boolean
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
            hasFileProblems: $hasFileProblems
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

interface TitlesQueryOptions {
    libraryId: string;
    isScanning: boolean;
    state: TitlesListState;
    offset: number;
    limit: number;
}

export function useTitlesQuery({
    libraryId,
    isScanning,
    state,
    offset,
    limit,
}: TitlesQueryOptions): QueryResult<GQLTitlesListQuery, GQLTitlesListQueryVariables> {
    const { language } = useAdminLanguage();
    const { search, filter, sort } = state;
    const { quality, genre, metadataStatus, matchSource, type, episodes, files } = filter;

    return useQuery<GQLTitlesListQuery, GQLTitlesListQueryVariables>(titlesListQuery, {
        variables: {
            filter: {
                library: { equal: libraryId },
                ...(metadataStatus.length > 0 && { metadataStatus: { isAnyOf: metadataStatus } }),
                ...(matchSource.length > 0 && { matchSource: { isAnyOf: matchSource } }),
                ...(type.length > 0 && { type: { isAnyOf: type } }),
            },
            search: search.trim() || undefined,
            qualities: quality.length > 0 ? quality : undefined,
            genres: genre.length > 0 ? genre : undefined,
            hasMissingEpisodes: episodes.includes("missing") || undefined,
            hasFileProblems: files.includes("problem") || undefined,
            language,
            sort: [{ field: sort.field, direction: sort.direction === "asc" ? "ASC" : "DESC" }],
            offset,
            limit,
        },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
        pollInterval: isScanning ? POLL_INTERVAL_MS : 0,
    });
}
