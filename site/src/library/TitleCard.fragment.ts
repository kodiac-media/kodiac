import { gql } from "@dextinity/site-nextjs";

export const titleCardFragment = gql`
    fragment TitleCard on Title {
        id
        type
        name(language: $language)
        year
        posterSmall: posterUrl(width: 256)
        posterLarge: posterUrl(width: 384)
    }
`;
