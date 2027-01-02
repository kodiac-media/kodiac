import { gql } from "@dextinity/site-nextjs";
import { titleCardFragment } from "@src/library/TitleCard.fragment";
import { mainRatingFragment } from "@src/title/MainRating.fragment";

export const rowPosterFragment = gql`
    fragment RowPoster on Title {
        ...TitleCard
        genres
        ...MainRating
    }
    ${titleCardFragment}
    ${mainRatingFragment}
`;

export const rowLandscapeFragment = gql`
    fragment RowLandscape on Title {
        id
        name(language: $language)
        backdrop384: backdropUrl(width: 384)
        backdrop828: backdropUrl(width: 828)
    }
`;
