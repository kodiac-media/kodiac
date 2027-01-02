import { gql, useMutation, useQuery } from "@apollo/client";
import { Alert, Button, Loading, LocalErrorScopeApolloContext, Tooltip } from "@dextinity/admin";
import { Check, Search } from "@dextinity/admin-icons";
import { Box, ButtonBase, Chip, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { EmptyState } from "@src/common/EmptyState";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { ImagePlaceholder, LoadingImage } from "@src/common/LoadingImage";
import { QueryError } from "@src/common/QueryError";
import { SearchField } from "@src/common/SearchField";
import type { GQLMatchSource, GQLTitleType } from "@src/graphql.generated";
import { type ComponentProps, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { TitleType } from "../enums/TitleType";
import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { EntryEpisodeForm } from "./EntryEpisodeForm";
import { NotFoundReason, notFoundReasonFragment } from "./NotFoundReason";
import type {
    GQLAssignTitleToEntryMutation,
    GQLAssignTitleToEntryMutationVariables,
    GQLMatchTitleMutation,
    GQLMatchTitleMutationVariables,
    GQLMetadataCandidatesQuery,
    GQLMetadataCandidatesQueryVariables,
    GQLResetTitleMatchMutation,
    GQLResetTitleMatchMutationVariables,
    GQLTitleMatchQuery,
    GQLTitleMatchQueryVariables,
} from "./TitleMatch.generated";
import { titleMetadataFragment } from "./titleMetadata";

/** Names of the websites, which are the same in every language */
const sourceNames = { anidb: "AniDB", search: "TMDB" } satisfies Partial<Record<GQLMatchSource, string>>;
const candidateSources = ["anidb", "search"] as const;
type SourceFilter = "all" | (typeof candidateSources)[number];

const titleMatchQuery = gql`
    query TitleMatch($id: ID!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            metadataId
            metadataStatus
            matchSource
            files {
                id
                path
            }
            ...NotFoundReason
        }
    }
    ${notFoundReasonFragment}
`;

const metadataCandidatesQuery = gql`
    query MetadataCandidates($titleId: ID!, $search: String!, $type: TitleType!, $language: Language!) {
        metadataCandidates(titleId: $titleId, search: $search, type: $type, language: $language) {
            id
            name
            originalName
            year
            overview
            sources
            posterUrl(width: 320)
        }
    }
`;

const matchTitleMutation = gql`
    mutation MatchTitle($id: ID!, $metadataId: ID!, $language: Language!) {
        matchTitle(id: $id, metadataId: $metadataId) {
            ...TitleMetadata
            metadataId
        }
    }
    ${titleMetadataFragment}
`;

const assignTitleToEntryMutation = gql`
    mutation AssignTitleToEntry($id: ID!, $input: EntryAssignmentInput!) {
        assignTitleToEntry(id: $id, input: $input)
    }
`;

const resetTitleMatchMutation = gql`
    mutation ResetTitleMatch($id: ID!) {
        resetTitleMatch(id: $id)
    }
`;

interface TitleMatchProps {
    id: string;
    onMatched: () => void;
    /** The file belongs to another title now, and this one does not exist anymore */
    onMoved: () => void;
    /** A scan has started that recognizes the title again */
    onReset: () => void;
}

export function TitleMatch({ id, ...callbacks }: TitleMatchProps) {
    const { data, error, refetch } = useQuery<GQLTitleMatchQuery, GQLTitleMatchQueryVariables>(titleMatchQuery, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
    });
    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!data) {
        return <Loading behavior="fillParent" />;
    }

    if (!data.isMetadataSourceConfigured) {
        return <MetadataSourceMissingAlert />;
    }
    return <CandidateSearch title={data.title} {...callbacks} />;
}

interface CandidateSearchProps extends Omit<TitleMatchProps, "id"> {
    title: GQLTitleMatchQuery["title"];
}

type Candidate = GQLMetadataCandidatesQuery["metadataCandidates"][number];

const titleTypes: GQLTitleType[] = ["movie", "series"];

function CandidateSearch({ title, onMatched, onMoved, onReset }: CandidateSearchProps) {
    const intl = useIntl();
    const { id, metadataStatus, matchSource, files, library } = title;
    const { language } = useAdminLanguage();
    const [search, setSearch] = useState(title.detectedName);
    const [type, setType] = useState(title.type);
    const [source, setSource] = useState<SourceFilter>("all");
    const [chosen, setChosen] = useState<Candidate>();
    const [isChoosingEpisode, setIsChoosingEpisode] = useState(false);
    // If loading failed, the entry can be assigned again
    const assignedId = metadataStatus === "matched" && type === title.type ? title.metadataId : null;

    const { data, previousData, loading, error } = useQuery<GQLMetadataCandidatesQuery, GQLMetadataCandidatesQueryVariables>(
        metadataCandidatesQuery,
        {
            variables: { titleId: id, search: search.trim(), type, language },
            context: LocalErrorScopeApolloContext,
            skip: !search.trim(),
        },
    );
    const [matchTitle, { data: matchData, loading: isMatching, error: matchError }] = useMutation<
        GQLMatchTitleMutation,
        GQLMatchTitleMutationVariables
    >(matchTitleMutation, {
        context: LocalErrorScopeApolloContext,
        onCompleted: ({ matchTitle }) => {
            if (matchTitle.metadataStatus === "matched") {
                onMatched();
            }
        },
        onError: () => {},
    });
    const [assignToEntry, { loading: isMoving, error: moveError }] = useMutation<
        GQLAssignTitleToEntryMutation,
        GQLAssignTitleToEntryMutationVariables
    >(assignTitleToEntryMutation, { context: LocalErrorScopeApolloContext, onCompleted: onMoved, onError: () => {} });
    const [reset, { loading: isResetting, error: resetError }] = useMutation<GQLResetTitleMatchMutation, GQLResetTitleMatchMutationVariables>(
        resetTitleMatchMutation,
        { variables: { id }, context: LocalErrorScopeApolloContext, onCompleted: onReset, onError: () => {} },
    );
    const isSaving = isMatching || isMoving || isResetting;
    const saveError = matchError ?? moveError ?? resetError;

    const found = search.trim() && !error ? (data ?? previousData)?.metadataCandidates : undefined;
    // The previous results can be of the other type, whose IDs stand for other entries
    const isOutdated = !data;
    const candidates = found?.filter(({ sources }) => source === "all" || sources.includes(source));
    const matchedStatus = matchData?.matchTitle.metadataStatus;

    const assign = (candidate: Candidate) => {
        setChosen(candidate);
        if (type === title.type) {
            matchTitle({ variables: { id, metadataId: candidate.id, language } });
        } else if (type === "series") {
            setIsChoosingEpisode(true);
        } else {
            assignToEntry({ variables: { id, input: { type, metadataId: candidate.id } } });
        }
    };

    if (chosen && isChoosingEpisode) {
        return (
            <Stack spacing={4} sx={{ minHeight: "100%" }}>
                {moveError && (
                    <Alert severity="error">
                        <ApiErrorReason error={moveError} />
                    </Alert>
                )}
                <EntryEpisodeForm
                    titleId={id}
                    path={files[0].path}
                    entry={chosen}
                    isSaving={isMoving}
                    onBack={() => setIsChoosingEpisode(false)}
                    onAssign={(place) => assignToEntry({ variables: { id, input: { type, metadataId: chosen.id, ...place } } })}
                />
            </Stack>
        );
    }

    return (
        <Stack spacing={4} sx={{ minHeight: "100%" }}>
            {metadataStatus === "notFound" && (
                <Alert severity="warning">
                    <NotFoundReason title={title} />
                </Alert>
            )}
            {matchSource === "manual" && (
                <Alert
                    severity="info"
                    action={
                        <Button variant="textDark" disabled={isSaving} onClick={() => reset()}>
                            <FormattedMessage id="library.assignFileDialog.automatic" defaultMessage="Assign automatically" />
                        </Button>
                    }
                >
                    <FormattedMessage id="library.assignFileDialog.manual" defaultMessage="Assigned manually. Scans don't change this." />
                </Alert>
            )}
            <Typography>
                {type === title.type ? (
                    <FormattedMessage
                        id="library.titleMatch.description"
                        defaultMessage="Loads names, descriptions and images of the chosen entry from TMDB. Manually changed texts stay."
                    />
                ) : (
                    <FormattedMessage
                        id="library.titleMatch.otherType"
                        defaultMessage="Moves the file to the chosen entry and deletes this title, including its manually changed texts and images."
                    />
                )}
                {library.type === "anime" && (
                    <>
                        {" "}
                        <FormattedMessage
                            id="library.titleMatch.anidb"
                            defaultMessage="AniDB only helps to find anime that have another name there."
                        />
                    </>
                )}
            </Typography>
            <SearchField
                fullWidth
                value={search}
                onChange={setSearch}
                label={intl.formatMessage({ id: "library.titleMatch.search", defaultMessage: "Name, TMDB ID or link" })}
            />
            {/* The episode of each file would have to be chosen, which is possible with the files themselves */}
            {(files.length === 1 || library.type === "anime") && (
                <Filters>
                    {files.length === 1 && (
                        <ToggleButtonGroup
                            exclusive
                            size="small"
                            value={type}
                            // The value is `null` when the active button is clicked
                            onChange={(_, value: GQLTitleType | null) => value && setType(value)}
                            aria-label={intl.formatMessage({ id: "library.title.type", defaultMessage: "Type" })}
                        >
                            {titleTypes.map((value) => (
                                <ToggleButton key={value} value={value}>
                                    <TitleType value={value} />
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    )}
                    {library.type === "anime" && (
                        <ToggleButtonGroup
                            exclusive
                            size="small"
                            value={source}
                            onChange={(_, value: SourceFilter | null) => value && setSource(value)}
                            aria-label={intl.formatMessage({ id: "library.titleMatch.source", defaultMessage: "Found by" })}
                        >
                            <ToggleButton value="all">
                                <FormattedMessage id="library.titleMatch.allSources" defaultMessage="All" />
                            </ToggleButton>
                            {candidateSources.map((value) => (
                                <ToggleButton key={value} value={value}>
                                    {sourceNames[value]}
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    )}
                </Filters>
            )}

            {saveError && (
                <Alert severity="error">
                    <ApiErrorReason error={saveError} />
                </Alert>
            )}
            {loading && !candidates && <Loading behavior="fillParent" />}
            {matchedStatus === "notFound" && (
                <Alert severity="error">
                    <FormattedMessage id="library.notFoundReason.missingEntry" defaultMessage="TMDB does not have the assigned entry." />
                </Alert>
            )}
            {(error || (matchedStatus && !["matched", "notFound"].includes(matchedStatus))) && (
                <Alert severity="error">
                    <FormattedMessage id="library.titleMatch.error" defaultMessage="TMDB cannot be reached or rejected the access token." />
                </Alert>
            )}
            {candidates?.length === 0 && (
                <Box sx={{ display: "grid", flexGrow: 1 }}>
                    <EmptyState
                        icon={<Search />}
                        title={<FormattedMessage id="library.titleMatch.empty.title" defaultMessage="Nothing found" />}
                        description={
                            source === "anidb" ? (
                                <FormattedMessage id="library.titleMatch.empty.anidb" defaultMessage="AniDB does not know this name." />
                            ) : (
                                <FormattedMessage id="library.titleMatch.empty.description" defaultMessage="A different spelling may help." />
                            )
                        }
                    />
                </Box>
            )}
            {candidates && candidates.length > 0 && (
                <Candidates aria-busy={loading}>
                    {candidates.map((candidate) => (
                        <CandidateTile
                            key={candidate.id}
                            candidate={candidate}
                            isAssigned={candidate.id === assignedId}
                            isSaving={isSaving && chosen?.id === candidate.id}
                            disabled={isSaving || isOutdated}
                            hasSources={library.type === "anime"}
                            onAssign={() => assign(candidate)}
                        />
                    ))}
                </Candidates>
            )}
        </Stack>
    );
}

interface CandidateTileProps {
    candidate: Candidate;
    isAssigned: boolean;
    isSaving: boolean;
    disabled: boolean;
    hasSources: boolean;
    onAssign: () => void;
}

function CandidateTile({
    candidate: { name, originalName, year, overview, posterUrl, sources },
    isAssigned,
    isSaving,
    disabled,
    hasSources,
    onAssign,
}: CandidateTileProps) {
    return (
        <Tooltip
            title={
                <>
                    {originalName !== name && (
                        <Typography component="span" variant="subtitle2">
                            {originalName}
                        </Typography>
                    )}
                    {overview && <Overview>{overview}</Overview>}
                </>
            }
            disableHoverListener={originalName === name && !overview}
            describeChild
            enterDelay={500}
            enterNextDelay={500}
        >
            <Tile disabled={disabled || isAssigned} onClick={onAssign}>
                <Poster>
                    {posterUrl ? <LoadingImage src={posterUrl} loading="lazy" /> : <ImagePlaceholder />}
                    {hasSources && (
                        <Sources>
                            {candidateSources
                                .filter((source) => sources.includes(source))
                                .map((source) => (
                                    <Chip key={source} size="small" label={sourceNames[source]} />
                                ))}
                        </Sources>
                    )}
                    {isSaving && (
                        <Saving>
                            <Loading behavior="fillParent" />
                        </Saving>
                    )}
                    {!isSaving && (
                        <Action className={isAssigned ? undefined : "assign"}>
                            {isAssigned ? (
                                <>
                                    <Check fontSize="inherit" />
                                    <FormattedMessage id="library.titleMatch.current" defaultMessage="Assigned" />
                                </>
                            ) : (
                                <FormattedMessage id="library.titleMatch.assign" defaultMessage="Assign" />
                            )}
                        </Action>
                    )}
                </Poster>
                <Name variant="body2">{name}</Name>
                <Typography variant="body2" color="textSecondary" sx={{ fontWeight: 400 }}>
                    {year ?? <FormattedMessage id="library.titleMatch.unknownYear" defaultMessage="Year unknown" />}
                </Typography>
            </Tile>
        </Tooltip>
    );
}

const Filters = styled("div")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    gap: theme.spacing(4),
}));

const Sources = styled("span")(({ theme }) => ({
    position: "absolute",
    top: theme.spacing(1),
    left: theme.spacing(1),
    display: "flex",
    gap: theme.spacing(1),
}));

const Candidates = styled("div")(({ theme }) => ({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
    gap: theme.spacing(4),
    "&[aria-busy=true]": { opacity: 0.6 },
}));

const Tile = styled(ButtonBase)(({ theme }) => ({
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "flex-start",
    textAlign: "left",
    "&:hover .poster, &:focus-visible .poster": { outline: `2px solid ${theme.palette.primary.main}` },
    // Devices without a mouse always show the action
    "@media (hover: hover)": {
        "&:not(:hover, :focus-visible) .assign": { opacity: 0 },
    },
}));

const Poster = styled((props: ComponentProps<"span">) => <span {...props} className={`poster ${props.className}`} />)(({ theme }) => ({
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    aspectRatio: "2 / 3",
    marginBottom: theme.spacing(2),
    overflow: "hidden",
    borderRadius: 4,
    backgroundColor: theme.palette.grey[100],
}));

const Action = styled("span")(({ theme }) => ({
    ...theme.typography.subtitle2,
    position: "absolute",
    right: 0,
    bottom: 0,
    left: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing(1),
    padding: theme.spacing(2),
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
}));

const Saving = styled("span")({
    position: "absolute",
    inset: 0,
    display: "flex",
    backgroundColor: "rgba(255, 255, 255, 0.7)",
});

const Name = styled(Typography)({
    display: "-webkit-box",
    overflow: "hidden",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 2,
});

const Overview = styled("span")({
    display: "-webkit-box",
    overflow: "hidden",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 6,
});
