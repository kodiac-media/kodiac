import { gql } from "@dextinity/site-nextjs";
import { titleCardFragment } from "@src/library/TitleCard.fragment";
import { mainRatingFragment } from "@src/title/MainRating.fragment";
import { titleLogoFragment } from "@src/title/TitleLogo.fragment";

export const searchResultFragment = gql`
    fragment SearchResult on Title {
        ...TitleCard
        ...TitleLogo
        ...MainRating
        genres
        runtimeMinutes
        overview(language: $language)
        backdrop384: backdropUrl(width: 384)
        backdrop828: backdropUrl(width: 828)
    }
    ${titleCardFragment}
    ${titleLogoFragment}
    ${mainRatingFragment}
`;
