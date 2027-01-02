import { gql } from "@dextinity/site-nextjs";
import { titleCardFragment } from "@src/library/TitleCard.fragment";
import { mainRatingFragment } from "@src/title/MainRating.fragment";
import { titleLogoFragment } from "@src/title/TitleLogo.fragment";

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
        thumbnail(language: $language) {
            small: url(width: 384)
            large: url(width: 828)
        }
        backdropSmall: backdropUrl(width: 384)
        backdropLarge: backdropUrl(width: 828)
        ...TitleLogo
    }
    ${titleLogoFragment}
`;
