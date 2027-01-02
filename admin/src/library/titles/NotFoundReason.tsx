import { gql } from "@apollo/client";
import { FormattedMessage } from "react-intl";

import type { GQLNotFoundReasonFragment } from "./NotFoundReason.generated";

export const notFoundReasonFragment = gql`
    fragment NotFoundReason on Title {
        id
        type
        detectedName
        detectedYear
        notFoundReason
        library {
            id
            type
        }
    }
`;

/** Explains why a title has no entry in TMDB. */
export function NotFoundReason({ title }: { title: GQLNotFoundReasonFragment }) {
    const { type, library } = title;
    return (
        <>
            <Reason title={title} />
            {type === "movie" && library.type !== "movies" && (
                <>
                    {" "}
                    <FormattedMessage
                        id="library.notFoundReason.movie"
                        defaultMessage="It counts as a movie, because its file name has no episode number."
                    />
                </>
            )}
        </>
    );
}

function Reason({ title: { type, detectedName: name, detectedYear, notFoundReason } }: { title: GQLNotFoundReasonFragment }) {
    switch (notFoundReason) {
        case "noResults":
            return (
                <FormattedMessage
                    id="library.notFoundReason.noResults"
                    defaultMessage="TMDB finds no {type, select, movie {movie} other {series}} with the name “{name}”."
                    values={{ type, name }}
                />
            );
        case "differentName":
            return (
                <FormattedMessage
                    id="library.notFoundReason.differentName"
                    defaultMessage="TMDB only finds {type, select, movie {movies} other {series}} with another name than “{name}”."
                    values={{ type, name }}
                />
            );
        case "differentYear":
            return (
                <FormattedMessage
                    id="library.notFoundReason.differentYear"
                    defaultMessage="TMDB has “{name}”, but not from {year}."
                    values={{ name, year: String(detectedYear) }}
                />
            );
        case "missingEntry":
            return <FormattedMessage id="library.notFoundReason.missingEntry" defaultMessage="TMDB does not have the assigned entry." />;
        default:
            return <FormattedMessage id="library.notFoundReason.unknown" defaultMessage="TMDB has no matching entry." />;
    }
}
