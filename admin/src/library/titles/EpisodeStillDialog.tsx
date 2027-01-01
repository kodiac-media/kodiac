import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { Dialog, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DialogContent } from "@mui/material";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import { FormattedMessage } from "react-intl";

import type {
    GQLAvailableEpisodeStillsQuery,
    GQLAvailableEpisodeStillsQueryVariables,
    GQLEpisodeStillQuery,
    GQLEpisodeStillQueryVariables,
    GQLUpdateEpisodeStillMutation,
    GQLUpdateEpisodeStillMutationVariables,
} from "./EpisodeStillDialog.generated";
import { ImageSelection } from "./ImageSelection";
import { useUploadImage } from "./useUploadImage";

export const episodeStillFragment = gql`
    fragment EpisodeStillImages on Episode {
        id
        updatedAt
        isStillLocked
        hasUploadedStill
        stillUrl(width: 256)
        stillUrl640: stillUrl(width: 640)
        stillUrl1200: stillUrl(width: 1200)
        stillUrl2048: stillUrl(width: 2048)
        stillUrl2560: stillUrl(width: 2560)
        stillUrl3840: stillUrl(width: 3840)
    }
`;

const episodeQuery = gql`
    query EpisodeStill($id: ID!) {
        isMetadataSourceConfigured
        episode(id: $id) {
            ...EpisodeStillImages
        }
    }
    ${episodeStillFragment}
`;

const availableImagesQuery = gql`
    query AvailableEpisodeStills($id: ID!) {
        episode(id: $id) {
            id
            availableStills {
                path
                language
                width
                height
                isCurrent
                url(width: 640)
            }
        }
    }
`;

const updateEpisodeStillMutation = gql`
    mutation UpdateEpisodeStill($id: ID!, $input: ImageUpdateInput!) {
        updateEpisodeStill(id: $id, input: $input) {
            ...EpisodeStillImages
        }
    }
    ${episodeStillFragment}
`;

interface EpisodeStillDialogProps {
    /** `name` includes the number */
    episode: { id: string; name: string };
    onClose: () => void;
}

export function EpisodeStillDialog({ episode: { id, name }, onClose }: EpisodeStillDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.episodeStill.title" defaultMessage="Change scene image of “{name}”" values={{ name }} />}
        >
            <DialogContent sx={{ height: 640 }}>
                <EpisodeStillSelection
                    id={id}
                    onSelected={() => {
                        onClose();
                        showSuccess(
                            <FormattedMessage id="library.episodeStill.saved" defaultMessage="Scene image of “{name}” changed" values={{ name }} />,
                        );
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

function EpisodeStillSelection({ id, onSelected }: { id: string; onSelected: () => void }) {
    const client = useApolloClient();
    const { data, error, refetch } = useQuery<GQLEpisodeStillQuery, GQLEpisodeStillQueryVariables>(episodeQuery, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    // Separate, because TMDB can be slow or unavailable
    const available = useQuery<GQLAvailableEpisodeStillsQuery, GQLAvailableEpisodeStillsQueryVariables>(availableImagesQuery, {
        variables: { id },
        skip: !data?.isMetadataSourceConfigured,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateImage, { loading: isUpdating, error: updateError }] = useMutation<
        GQLUpdateEpisodeStillMutation,
        GQLUpdateEpisodeStillMutationVariables
    >(updateEpisodeStillMutation, { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} });
    const { upload, isUploading, uploadError } = useUploadImage({
        path: `episodes/${id}/still`,
        onUploaded: async () => {
            // Updates the image everywhere in the admin
            await client.query<GQLEpisodeStillQuery, GQLEpisodeStillQueryVariables>({
                query: episodeQuery,
                variables: { id },
                context: LocalErrorScopeApolloContext,
                fetchPolicy: "network-only",
            });
            onSelected();
        },
    });

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!data) {
        return <Loading behavior="fillParent" />;
    }

    const { isStillLocked, hasUploadedStill, stillUrl640 } = data.episode;

    return (
        <ImageSelection
            type="backdrop"
            disabled={isUpdating || isUploading}
            isChosen={isStillLocked}
            changeError={uploadError ?? (updateError && <ApiErrorReason error={updateError} />)}
            uploadedImageUrl={hasUploadedStill ? (stillUrl640 ?? undefined) : undefined}
            isUploading={isUploading}
            onUpload={upload}
            onSelect={(path) => updateImage({ variables: { id, input: { path } } })}
            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
            images={available.data?.episode.availableStills}
            error={available.error}
            onRetry={() => available.refetch()}
        />
    );
}
