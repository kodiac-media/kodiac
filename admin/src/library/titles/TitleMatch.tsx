import { gql, useMutation, useQuery } from "@apollo/client";
import { Alert, Loading, LocalErrorScopeApolloContext, Tooltip } from "@dextinity/admin";
import { Check, Search, Video } from "@dextinity/admin-icons";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { EmptyState } from "@src/common/EmptyState";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { QueryError } from "@src/common/QueryError";
import { SearchField } from "@src/common/SearchField";
import { type ComponentProps, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import type {
    GQLMatchTitleMutation,
    GQLMatchTitleMutationVariables,
    GQLMetadataCandidatesQuery,
    GQLMetadataCandidatesQueryVariables,
    GQLTitleMatchQuery,
    GQLTitleMatchQueryVariables,
} from "./TitleMatch.generated";
import { titleMetadataFragment } from "./titleMetadata";

const titleMatchQuery = gql`
    query TitleMatch($id: ID!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            detectedName
            metadataId
            metadataStatus
        }
    }
`;

const metadataCandidatesQuery = gql`
    query MetadataCandidates($titleId: ID!, $search: String!, $language: Language!) {
        metadataCandidates(titleId: $titleId, search: $search, language: $language) {
            id
            name
            originalName
            year
            overview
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

interface TitleMatchProps {
    id: string;
    onMatched: () => void;
}

export function TitleMatch({ id, onMatched }: TitleMatchProps) {
    const { data, error, refetch } = useQuery<GQLTitleMatchQuery, GQLTitleMatchQueryVariables>(titleMatchQuery, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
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
    // If loading failed, the entry can be assigned again
    const assignedId = data.title.metadataStatus === "matched" ? data.title.metadataId : null;
    return <CandidateSearch id={id} detectedName={data.title.detectedName} currentMetadataId={assignedId} onMatched={onMatched} />;
}

interface CandidateSearchProps extends TitleMatchProps {
    detectedName: string;
    currentMetadataId: string | null;
}

function CandidateSearch({ id, detectedName, currentMetadataId, onMatched }: CandidateSearchProps) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const [search, setSearch] = useState(detectedName);
    const [chosenId, setChosenId] = useState<string>();

    const { data, previousData, loading, error } = useQuery<GQLMetadataCandidatesQuery, GQLMetadataCandidatesQueryVariables>(
        metadataCandidatesQuery,
        {
            variables: { titleId: id, search: search.trim(), language },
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
    const candidates = search.trim() && !error ? (data ?? previousData)?.metadataCandidates : undefined;
    const hasNotLoaded = matchData && matchData.matchTitle.metadataStatus !== "matched";

    return (
        <Stack spacing={4} sx={{ minHeight: "100%" }}>
            <Typography>
                <FormattedMessage
                    id="library.titleMatch.description"
                    defaultMessage="Loads names, descriptions and images of the chosen entry. Manually changed texts stay."
                />
            </Typography>
            <SearchField
                fullWidth
                value={search}
                onChange={setSearch}
                label={intl.formatMessage({ id: "library.titleMatch.search", defaultMessage: "Search TMDB" })}
            />

            {matchError && (
                <Alert severity="error">
                    <ApiErrorReason error={matchError} />
                </Alert>
            )}
            {loading && !candidates && <Loading behavior="fillParent" />}
            {(error || hasNotLoaded) && (
                <Alert severity="error">
                    <FormattedMessage id="library.titleMatch.error" defaultMessage="TMDB cannot be reached or rejected the access token." />
                </Alert>
            )}
            {candidates?.length === 0 && (
                <Box sx={{ display: "grid", flexGrow: 1 }}>
                    <EmptyState
                        icon={<Search />}
                        title={<FormattedMessage id="library.titleMatch.empty.title" defaultMessage="Nothing found" />}
                        description={<FormattedMessage id="library.titleMatch.empty.description" defaultMessage="A different spelling may help." />}
                    />
                </Box>
            )}
            {candidates && candidates.length > 0 && (
                <Candidates aria-busy={loading}>
                    {candidates.map((candidate) => (
                        <CandidateTile
                            key={candidate.id}
                            candidate={candidate}
                            isAssigned={candidate.id === currentMetadataId}
                            isSaving={isMatching && chosenId === candidate.id}
                            disabled={isMatching}
                            onAssign={() => {
                                setChosenId(candidate.id);
                                matchTitle({ variables: { id, metadataId: candidate.id, language } });
                            }}
                        />
                    ))}
                </Candidates>
            )}
            <Typography variant="body2" color="textSecondary">
                <FormattedMessage id="library.tmdbNotice" defaultMessage="This product uses the TMDB API but is not endorsed or certified by TMDB." />
            </Typography>
        </Stack>
    );
}

interface CandidateTileProps {
    candidate: GQLMetadataCandidatesQuery["metadataCandidates"][number];
    isAssigned: boolean;
    isSaving: boolean;
    disabled: boolean;
    onAssign: () => void;
}

function CandidateTile({
    candidate: { name, originalName, year, overview, posterUrl },
    isAssigned,
    isSaving,
    disabled,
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
                    {posterUrl ? <PosterImage src={posterUrl} alt="" loading="lazy" /> : <Video color="disabled" fontSize="large" />}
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

const PosterImage = styled("img")({
    width: "100%",
    height: "100%",
    objectFit: "cover",
});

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
