import { gql } from "@apollo/client";
import { Alert, Button } from "@dextinity/admin";
import { ChevronDown, ChevronUp } from "@dextinity/admin-icons";
import { alertClasses } from "@mui/material";
import { styled } from "@mui/material/styles";
import type { GQLFileProblemReason } from "@src/graphql.generated";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { GQLFileProblemsFragment } from "./FileProblems.generated";
import { getNumberRanges } from "./getNumberRanges";
import { getSeasonName } from "./getSeasonName";

export const fileProblemsFragment = gql`
    fragment FileProblems on Title {
        type
        fileProblems {
            reason
            isIgnored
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

const reasons: GQLFileProblemReason[] = ["tooShort", "tooLong", "unknownEpisode"];

interface FileProblemsProps {
    title: GQLFileProblemsFragment;
    onIgnore: () => void;
}

/** Warns about files that are probably incomplete or assigned to the wrong episode. */
export function FileProblems({ title: { type, fileProblems, seasons }, onIgnore }: FileProblemsProps) {
    const intl = useIntl();
    const detailsId = useId();
    const [isExpanded, setIsExpanded] = useState(false);
    const problems = fileProblems.filter(({ isIgnored }) => !isIgnored);
    const isMovie = type === "movie";

    const groups = reasons.flatMap((reason) => {
        const fileIds = new Set(problems.filter((problem) => problem.reason === reason).map(({ file }) => file.id));
        const episodes = seasons.flatMap(({ id, number, episodes }) => {
            const numbers = episodes.filter(({ files }) => files.some((file) => fileIds.has(file.id))).map((episode) => episode.number);
            return numbers.length > 0 ? [{ id, season: getSeasonName(intl, number), numbers: getNumberRanges(numbers) }] : [];
        });
        return fileIds.size > 0 ? [{ reason, count: fileIds.size, episodes }] : [];
    });
    if (groups.length === 0) {
        return null;
    }

    const hasSeveralReasons = groups.length > 1;
    const hasDetails = hasSeveralReasons || groups[0].episodes.length > 0;
    const ignoreLabel = intl.formatMessage({ id: "library.fileProblems.ignore", defaultMessage: "Hide warning" });
    return (
        <ProblemsAlert
            severity="warning"
            onClose={onIgnore}
            slotProps={{ closeIcon: { "aria-label": ignoreLabel, title: ignoreLabel } }}
            action={
                hasDetails && (
                    <Button
                        variant="textDark"
                        endIcon={isExpanded ? <ChevronUp /> : <ChevronDown />}
                        aria-expanded={isExpanded}
                        aria-controls={isExpanded ? detailsId : undefined}
                        onClick={() => setIsExpanded(!isExpanded)}
                    >
                        <FormattedMessage id="library.fileProblems.details" defaultMessage="Details" />
                    </Button>
                )
            }
        >
            {hasSeveralReasons ? (
                <Summary isMovie={isMovie} count={problems.length} />
            ) : (
                <Reason reason={groups[0].reason} isMovie={isMovie} count={groups[0].count} />
            )}
            {isExpanded && (
                <span id={detailsId}>
                    {groups.map(({ reason, count, episodes }) => (
                        <Group key={reason}>
                            {hasSeveralReasons && <Reason reason={reason} isMovie={isMovie} count={count} />}
                            {episodes.map(({ id, season, numbers }) => (
                                <Episodes key={id}>
                                    <FormattedMessage
                                        id="library.fileProblems.episodes"
                                        defaultMessage="{season}: {numbers}"
                                        values={{ season, numbers }}
                                    />
                                </Episodes>
                            ))}
                        </Group>
                    ))}
                </span>
            )}
        </ProblemsAlert>
    );
}

// The icon and the buttons stay next to the first line while the details are open
const ProblemsAlert = styled(Alert)(({ theme }) => ({
    marginBottom: theme.spacing(4),
    [`&, & .${alertClasses.message}`]: {
        alignItems: "flex-start",
    },
    [`& .${alertClasses.icon}, & .DextinityAdminAlert-text`]: {
        paddingTop: theme.spacing(2),
        paddingBottom: theme.spacing(2),
    },
}));

// The text of an `Alert` is a paragraph, which cannot contain block elements
const Group = styled("span")(({ theme }) => ({
    display: "block",
    marginTop: theme.spacing(2),
}));

const Episodes = styled("span")(({ theme }) => ({
    display: "block",
    color: theme.palette.text.secondary,
}));

function Summary({ isMovie, count }: { isMovie: boolean; count: number }) {
    return isMovie ? (
        <FormattedMessage
            id="library.fileProblems.movieSummary"
            defaultMessage="{count, plural, one {A file does} other {# files do}} not fit to the movie."
            values={{ count }}
        />
    ) : (
        <FormattedMessage
            id="library.fileProblems.summary"
            defaultMessage="{count, plural, one {A file does not fit to its episode} other {# files do not fit to their episodes}}."
            values={{ count }}
        />
    );
}

function Reason({ reason, isMovie, count }: { reason: GQLFileProblemReason; isMovie: boolean; count: number }) {
    if (reason === "unknownEpisode") {
        return (
            <FormattedMessage
                id="library.fileProblems.unknownEpisode"
                defaultMessage="TMDB does not have the {count, plural, one {episode of a file} other {episodes of # files}}. The files may count differently."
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
            defaultMessage="{count, plural, one {A file is much shorter than its episode} other {# files are much shorter than their episodes}} and probably incomplete."
            values={{ count }}
        />
    ) : (
        <FormattedMessage
            id="library.fileProblems.tooLong"
            defaultMessage="{count, plural, one {A file is much longer than its episode and may contain} other {# files are much longer than their episodes and may contain}} something else."
            values={{ count }}
        />
    );
}
