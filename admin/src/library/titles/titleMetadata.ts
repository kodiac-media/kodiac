import { gql } from "@apollo/client";

import { titleBackdropFragment } from "./TitleHead";

/** Contains everything that changes when the metadata is loaded again. */
export const titleMetadataFragment = gql`
    fragment TitleMetadata on Title {
        id
        updatedAt
        name(language: $language)
        year
        genres
        sortName
        lockedFields
        originalName
        overview(language: $language)
        runtimeMinutes
        metadataStatus
        matchSource
        posterUrl(width: 320)
        ...TitleBackdrop
        translations {
            id
            language
            name
            overview
            lockedFields
        }
    }
    ${titleBackdropFragment}
`;

export const refreshTitleMutation = gql`
    mutation RefreshTitle($id: ID!, $language: Language!) {
        refreshTitle(id: $id) {
            ...TitleMetadata
            metadataLoadedAt
        }
    }
    ${titleMetadataFragment}
`;
