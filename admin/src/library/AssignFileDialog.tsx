import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { Alert, Button, Dialog, FieldContainer, Loading, LocalErrorScopeApolloContext, messages } from "@dextinity/admin";
import { DialogActions, DialogContent, Stack } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { MonospaceText } from "@src/common/MonospaceText";
import { QueryError } from "@src/common/QueryError";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type {
    GQLAssignFileDialogQuery,
    GQLAssignFileDialogQueryVariables,
    GQLAssignMediaFileMutation,
    GQLAssignMediaFileMutationVariables,
    GQLKnownEpisodesQuery,
    GQLKnownEpisodesQueryVariables,
    GQLResetMediaFileAssignmentMutation,
    GQLResetMediaFileAssignmentMutationVariables,
} from "./AssignFileDialog.generated";
import { NumbersAutocomplete } from "./NumbersAutocomplete";
import { TitleAutocomplete, titleOptionFragment } from "./TitleAutocomplete";
import type { GQLTitleOptionFragment } from "./TitleAutocomplete.generated";
import { getEpisodeName } from "./titles/getEpisodeName";
import { getSeasonName } from "./titles/getSeasonName";

const assignFileDialogQuery = gql`
    query AssignFileDialog($id: ID!, $language: Language!) {
        mediaFile(id: $id) {
            id
            path
            isAssignedManually
            assignment {
                title {
                    ...TitleOption
                }
                season
                episodes
            }
        }
    }
    ${titleOptionFragment}
`;

const knownEpisodesQuery = gql`
    query KnownEpisodes($titleId: ID!, $language: Language!) {
        title(id: $titleId) {
            id
            knownEpisodes {
                id
                number
                name(language: $language)
                season {
                    id
                    number
                }
            }
        }
    }
`;

const assignMediaFileMutation = gql`
    mutation AssignMediaFile($id: ID!, $input: MediaFileAssignmentInput!) {
        assignMediaFile(id: $id, input: $input)
    }
`;

const resetMediaFileAssignmentMutation = gql`
    mutation ResetMediaFileAssignment($id: ID!) {
        resetMediaFileAssignment(id: $id)
    }
`;

interface AssignFileDialogProps {
    fileId: string;
    libraryId: string;
    onClose: () => void;
    onAssigned?: () => void;
}

export function AssignFileDialog({ fileId, libraryId, onClose, onAssigned }: AssignFileDialogProps) {
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLAssignFileDialogQuery, GQLAssignFileDialogQueryVariables>(assignFileDialogQuery, {
        variables: { id: fileId, language },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
    });

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.assignFileDialog.title" defaultMessage="Assign file" />}
        >
            {data ? (
                <AssignFileForm file={data.mediaFile} libraryId={libraryId} onClose={onClose} onAssigned={onAssigned} />
            ) : (
                <DialogContent sx={{ height: 360 }}>
                    {error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading behavior="fillParent" />}
                </DialogContent>
            )}
        </Dialog>
    );
}

interface AssignFileFormProps extends Omit<AssignFileDialogProps, "fileId"> {
    file: GQLAssignFileDialogQuery["mediaFile"];
}

function AssignFileForm({ file: { id, path, isAssignedManually, assignment }, libraryId, onClose, onAssigned }: AssignFileFormProps) {
    const intl = useIntl();
    const client = useApolloClient();
    const { language } = useAdminLanguage();
    const { showSuccess } = useFeedbackSnackbar();
    const [title, setTitle] = useState<GQLTitleOptionFragment | null>(assignment?.title ?? null);
    const [season, setSeason] = useState<number | null>(assignment?.season ?? null);
    const [episodes, setEpisodes] = useState<number[]>(assignment?.episodes ?? []);
    const isSeries = title?.type === "series";

    const { data, error: episodesError } = useQuery<GQLKnownEpisodesQuery, GQLKnownEpisodesQueryVariables>(knownEpisodesQuery, {
        variables: { titleId: title?.id ?? "", language },
        skip: !isSeries,
        context: LocalErrorScopeApolloContext,
    });
    const knownEpisodes = data?.title.knownEpisodes ?? [];
    const seasonNumbers = [...new Set(knownEpisodes.map((episode) => episode.season.number))];
    const episodesOfSeason = knownEpisodes.filter((episode) => episode.season.number === season);

    const [assign, { loading: isAssigning, error: assignError }] = useMutation<GQLAssignMediaFileMutation, GQLAssignMediaFileMutationVariables>(
        assignMediaFileMutation,
        { context: LocalErrorScopeApolloContext, onError: () => {} },
    );
    const [reset, { loading: isResetting, error: resetError }] = useMutation<
        GQLResetMediaFileAssignmentMutation,
        GQLResetMediaFileAssignmentMutationVariables
    >(resetMediaFileAssignmentMutation, { variables: { id }, context: LocalErrorScopeApolloContext, onError: () => {} });
    const error = assignError ?? resetError ?? episodesError;
    const isSaving = isAssigning || isResetting;

    const reloadPage = () =>
        client.refetchQueries({ include: "active" }).catch(() => {
            // The pages show it
        });

    const save = async () => {
        if (!title) {
            return;
        }
        const { data } = await assign({
            variables: { id, input: { titleId: title.id, ...(isSeries ? { season, episodes } : { season: null, episodes: [] }) } },
        });
        if (data) {
            onClose();
            onAssigned?.();
            // `onAssigned` can leave a page whose title does not exist anymore
            setTimeout(reloadPage);
            showSuccess(
                <FormattedMessage id="library.assignFileDialog.saved" defaultMessage="File assigned to “{name}”" values={{ name: title.name }} />,
            );
        }
    };

    return (
        <>
            <DialogContent>
                <Stack spacing={4}>
                    {error && (
                        <Alert severity="error">
                            <ApiErrorReason error={error} />
                        </Alert>
                    )}
                    {isAssignedManually && (
                        <Alert
                            severity="info"
                            action={
                                <Button
                                    variant="textDark"
                                    disabled={isSaving}
                                    onClick={async () => {
                                        const { data } = await reset();
                                        if (data) {
                                            onClose();
                                            reloadPage();
                                            showSuccess(
                                                <FormattedMessage
                                                    id="library.assignFileDialog.reset"
                                                    defaultMessage="Scan started, which assigns the file automatically"
                                                />,
                                            );
                                        }
                                    }}
                                >
                                    <FormattedMessage id="library.assignFileDialog.automatic" defaultMessage="Assign automatically" />
                                </Button>
                            }
                        >
                            <FormattedMessage id="library.assignFileDialog.manual" defaultMessage="Assigned manually. Scans don't change this." />
                        </Alert>
                    )}
                    <MonospaceText sx={{ overflowWrap: "anywhere" }}>{path}</MonospaceText>
                    <div>
                        <FieldContainer
                            variant="horizontal"
                            fullWidth
                            required
                            label={<FormattedMessage id="library.assignFileDialog.assignTo" defaultMessage="Movie or series" />}
                        >
                            <TitleAutocomplete
                                libraryId={libraryId}
                                label={intl.formatMessage({ id: "library.assignFileDialog.assignTo", defaultMessage: "Movie or series" })}
                                value={title}
                                onChange={(nextTitle) => {
                                    setTitle(nextTitle);
                                    if (nextTitle?.id !== title?.id) {
                                        setSeason(null);
                                        setEpisodes([]);
                                    }
                                }}
                            />
                        </FieldContainer>
                        {isSeries && (
                            <>
                                <FieldContainer
                                    variant="horizontal"
                                    fullWidth
                                    required
                                    label={<FormattedMessage id="library.assignFileDialog.season" defaultMessage="Season" />}
                                >
                                    <NumbersAutocomplete
                                        label={intl.formatMessage({ id: "library.assignFileDialog.season", defaultMessage: "Season" })}
                                        options={seasonNumbers}
                                        getLabel={(number) => getSeasonName(intl, number)}
                                        value={season === null ? [] : [season]}
                                        onChange={(numbers) => {
                                            setSeason(numbers[0] ?? null);
                                            setEpisodes([]);
                                        }}
                                    />
                                </FieldContainer>
                                <FieldContainer
                                    variant="horizontal"
                                    fullWidth
                                    required
                                    disabled={season === null}
                                    label={<FormattedMessage id="library.assignFileDialog.episodes" defaultMessage="Episode" />}
                                >
                                    <NumbersAutocomplete
                                        multiple
                                        disabled={season === null}
                                        label={intl.formatMessage({ id: "library.assignFileDialog.episodes", defaultMessage: "Episode" })}
                                        options={episodesOfSeason.map(({ number }) => number)}
                                        getLabel={(number) => {
                                            const name = episodesOfSeason.find((episode) => episode.number === number)?.name ?? null;
                                            return name ? `${number}. ${name}` : getEpisodeName(intl, { name, number });
                                        }}
                                        value={episodes}
                                        onChange={setEpisodes}
                                    />
                                </FieldContainer>
                            </>
                        )}
                    </div>
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button variant="textDark" onClick={onClose}>
                    <FormattedMessage {...messages.cancel} />
                </Button>
                <Button disabled={!title || (isSeries && (season === null || episodes.length === 0)) || isSaving} onClick={save}>
                    <FormattedMessage id="library.assignFileDialog.save" defaultMessage="Assign" />
                </Button>
            </DialogActions>
        </>
    );
}
