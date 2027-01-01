import { gql } from "@dextinity/site-nextjs";

export const mainRatingFragment = gql`
    fragment MainRating on Title {
        mainRating {
            source
            value
            scale
        }
        ratingsProvider {
            name
        }
    }
`;
