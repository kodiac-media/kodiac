import { gql } from "@dextinity/site-nextjs";

import { titleLogoFragment } from "./TitleLogo.fragment";

export const titleDetailFragment = gql`
    fragment TitleDetail on Title {
        id
        type
        ...TitleLogo
        overview(language: $language)
        year
        runtimeMinutes
        posterSmall: posterUrl(width: 256)
        posterLarge: posterUrl(width: 384)
        mainRating {
            source
        }
        ratings {
            source
            value
            scale
        }
        ratingsProvider {
            name
            url
        }
        editions {
            name
            durationMs
            quality
        }
        library {
            id
            name
        }
        seasons {
            id
            number
            episodes(isOnePerFile: true) {
                id
                fileRuntimeMinutes
                episodesInFile {
                    id
                    number
                    name(language: $language)
                }
            }
        }
    }
    ${titleLogoFragment}
`;
