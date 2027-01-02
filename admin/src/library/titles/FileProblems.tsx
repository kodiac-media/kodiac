import { gql } from "@apollo/client";
import { Alert } from "@dextinity/admin";
import type { GQLFileProblemReason } from "@src/graphql.generated";
import { FormattedList, FormattedMessage } from "react-intl";

import type { GQLFileProblemsFragment } from "./FileProblems.generated";
import { formatEpisodeCode } from "./formatEpisodeCode";

export const fileProblemsFragment = gql`
    fragment FileProblems on Title {
        type
        fileProblems {
            reason
            file {
                id
            }
        }
        seasons(includeMissing: true) {
            id
            number
            episodes(includeMissing: true, isOnePerFile: true) {
                id
                number
                files {
                    id
                }
            }
        }
    }
`;

const MAX_EPISODES = 20;
const reasons: GQLFileProblemReason[] = ["tooShort", "tooLong", "unknownEpisode"];

/** Warns about files that are probably incomplete or assigned to the wrong episode. */
export function FileProblems({ title: { type, fileProblems, seasons } }: { title: GQLFileProblemsFragment }) {
    return reasons.map((reason) => {
        const fileIds = new Set(fileProblems.filter((problem) => problem.reason === reason).map(({ file }) => file.id));
        if (fileIds.size === 0) {
            return null;
        }
        const codes = seasons.flatMap(({ number: season, episodes }) =>
            episodes.filter(({ files }) => files.some(({ id }) => fileIds.has(id))).map(({ number }) => formatEpisodeCode(season, number)),
        );
        const hiddenCount = Math.max(0, codes.length - MAX_EPISODES);
        return (
            <Alert key={reason} severity="warning" sx={{ marginBottom: 4 }}>
                <Reason reason={reason} isMovie={type === "movie"} count={fileIds.size} />
                {codes.length > 0 && (
                    <>
                        {" "}
                        <FormattedList
                            type="unit"
                            value={[
                                ...codes.slice(0, MAX_EPISODES),
                                ...(hiddenCount > 0
                                    ? [
                                          <FormattedMessage
                                              key="more"
                                              id="library.fileProblems.more"
                                              defaultMessage="{count} more"
                                              values={{ count: hiddenCount }}
                                          />,
                                      ]
                                    : []),
                            ]}
                        />
                    </>
                )}
            </Alert>
        );
    });
}

function Reason({ reason, isMovie, count }: { reason: GQLFileProblemReason; isMovie: boolean; count: number }) {
    if (reason === "unknownEpisode") {
        return (
            <FormattedMessage
                id="library.fileProblems.unknownEpisode"
                defaultMessage="TMDB does not have {count, plural, one {this episode} other {these episodes}}. The files may count differently:"
                values={{ count }}
            />
        );
    }
    if (isMovie) {
        return reason === "tooShort" ? (
            <FormattedMessage
                id="library.fileProblems.movieTooShort"
                defaultMessage="{count, plural, one {A file is} other {# files are}} much shorter than the movie and probably incomplete."
                values={{ count }}
            />
        ) : (
            <FormattedMessage
                id="library.fileProblems.movieTooLong"
                defaultMessage="{count, plural, one {A file is} other {# files are}} much longer than the movie and may contain something else."
                values={{ count }}
            />
        );
    }
    return reason === "tooShort" ? (
        <FormattedMessage
            id="library.fileProblems.tooShort"
            defaultMessage="{count, plural, one {A file is much shorter than its episode} other {# files are much shorter than their episodes}} and probably incomplete:"
            values={{ count }}
        />
    ) : (
        <FormattedMessage
            id="library.fileProblems.tooLong"
            defaultMessage="{count, plural, one {A file is much longer than its episode and may contain} other {# files are much longer than their episodes and may contain}} something else:"
            values={{ count }}
        />
    );
}
