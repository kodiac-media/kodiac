import { gql } from "@apollo/client";

/** Contains everything that changes when the metadata is loaded again. */
export const titleMetadataFragment = gql`
    fragment TitleMetadata on Title {
        id
        updatedAt
        name(language: $language)
        year
        originalName
        metadataStatus
        posterUrl(width: 320)
        translations {
            id
            language
            name
            overview
            genres
            lockedFields
        }
    }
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
