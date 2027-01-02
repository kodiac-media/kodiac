import { gql } from "@dextinity/site-nextjs";

export const titleLogoFragment = gql`
    fragment TitleLogo on Title {
        name(language: $language)
        logo(language: $language) {
            aspectRatio
            small: url(width: 384)
            medium: url(width: 640)
            large: url(width: 1080)
        }
    }
`;
