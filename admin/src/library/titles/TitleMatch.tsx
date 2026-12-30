import { gql, useMutation, useQuery } from "@apollo/client";
import { Alert, type AlertProps, Button, Loading } from "@dextinity/admin";
import { Search } from "@dextinity/admin-icons";
import { InputBase, List, ListItem, ListItemText, Paper, Stack, Typography } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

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

export function TitleMatch({ id }: { id: string }) {
    const { data, error } = useQuery<GQLTitleMatchQuery, GQLTitleMatchQueryVariables>(titleMatchQuery, { variables: { id } });
    if (error) {
        throw error;
    }
    if (!data) {
        return <Loading behavior="fillPageHeight" />;
    }

    if (!data.isMetadataSourceConfigured) {
        return <MetadataSourceMissingAlert />;
    }
    return <CandidateSearch id={id} detectedName={data.title.detectedName} currentMetadataId={data.title.metadataId} />;
}

export function MetadataSourceMissingAlert({ sx }: Pick<AlertProps, "sx">) {
    return (
        <Alert severity="warning" sx={sx}>
            <FormattedMessage
                id="library.metadataSourceMissing"
                defaultMessage="Titles, descriptions and images are not loaded, because the access token for TMDB is missing. Enter it under System > Settings."
            />
        </Alert>
    );
}

interface CandidateSearchProps {
    id: string;
    detectedName: string;
    currentMetadataId: string | null;
}

function CandidateSearch({ id, detectedName, currentMetadataId }: CandidateSearchProps) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const [input, setInput] = useState(detectedName);
    const [search, setSearch] = useState(detectedName);

    const { data, loading, error } = useQuery<GQLMetadataCandidatesQuery, GQLMetadataCandidatesQueryVariables>(metadataCandidatesQuery, {
        variables: { titleId: id, search, language },
        context: { errorScope: "local" },
    });
    const [matchTitle, { loading: isMatching }] = useMutation<GQLMatchTitleMutation, GQLMatchTitleMutationVariables>(matchTitleMutation, {
        refetchQueries: ["TitleFiles"],
    });

    return (
        <Stack spacing={4}>
            <Typography>
                <FormattedMessage
                    id="library.titleMatch.description"
                    defaultMessage="Choose the right entry if the title was not found or assigned to the wrong one."
                />
            </Typography>
            <Stack
                component="form"
                direction="row"
                spacing={2}
                onSubmit={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setSearch(input.trim());
                }}
            >
                <InputBase
                    fullWidth
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    inputProps={{ "aria-label": intl.formatMessage({ id: "library.titleMatch.search", defaultMessage: "Search" }) }}
                />
                <Button type="submit" startIcon={<Search />} disabled={!input.trim()}>
                    <FormattedMessage id="library.titleMatch.search" defaultMessage="Search" />
                </Button>
            </Stack>

            {loading && <Loading behavior="fillParent" />}
            {error && (
                <Alert severity="error">
                    <FormattedMessage id="library.titleMatch.error" defaultMessage="TMDB cannot be reached or rejected the access token." />
                </Alert>
            )}
            {data?.metadataCandidates.length === 0 && (
                <Alert severity="info">
                    <FormattedMessage id="library.titleMatch.empty" defaultMessage="Nothing found. Try a different spelling." />
                </Alert>
            )}
            {data && data.metadataCandidates.length > 0 && (
                <Paper variant="outlined">
                    <List disablePadding>
                        {data.metadataCandidates.map((candidate) => (
                            <ListItem key={candidate.id} divider sx={{ gap: 4 }}>
                                <ListItemText
                                    primary={`${candidate.name}${candidate.year ? ` (${candidate.year})` : ""}`}
                                    secondary={candidate.overview || candidate.originalName}
                                />
                                <Button
                                    variant="secondary"
                                    disabled={isMatching || candidate.id === currentMetadataId}
                                    onClick={() => matchTitle({ variables: { id, metadataId: candidate.id, language } })}
                                >
                                    {candidate.id === currentMetadataId ? (
                                        <FormattedMessage id="library.titleMatch.current" defaultMessage="Assigned" />
                                    ) : (
                                        <FormattedMessage id="library.titleMatch.assign" defaultMessage="Assign" />
                                    )}
                                </Button>
                            </ListItem>
                        ))}
                    </List>
                </Paper>
            )}
        </Stack>
    );
}
