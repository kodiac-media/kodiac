import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { Dialog, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DialogContent } from "@mui/material";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import { FormattedMessage } from "react-intl";

import type {
    GQLAvailableStillsQuery,
    GQLAvailableStillsQueryVariables,
    GQLEpisodeImageQuery,
    GQLEpisodeImageQueryVariables,
    GQLUpdateEpisodeStillMutation,
    GQLUpdateEpisodeStillMutationVariables,
} from "./EpisodeImageDialog.generated";
import { ImageSelection } from "./ImageSelection";
import { useUploadImage } from "./useUploadImage";

export const episodeStillFragment = gql`
    fragment EpisodeStill on Episode {
        id
        updatedAt
        isStillLocked
        isStillUploaded
        stillUrl256: stillUrl(width: 256)
        stillUrl640: stillUrl(width: 640)
        stillUrl1200: stillUrl(width: 1200)
        stillUrl2048: stillUrl(width: 2048)
        stillUrl2560: stillUrl(width: 2560)
        stillUrl3840: stillUrl(width: 3840)
    }
`;

const episodeImageQuery = gql`
    query EpisodeImage($id: ID!) {
        isMetadataSourceConfigured
        episode(id: $id) {
            ...EpisodeStill
        }
    }
    ${episodeStillFragment}
`;

const availableStillsQuery = gql`
    query AvailableStills($id: ID!) {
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
    mutation UpdateEpisodeStill($id: ID!, $input: EpisodeStillUpdateInput!) {
        updateEpisodeStill(id: $id, input: $input) {
            ...EpisodeStill
        }
    }
    ${episodeStillFragment}
`;

interface EpisodeImageDialogProps {
    /** `name` includes the number */
    episode: { id: string; name: string };
    onClose: () => void;
}

export function EpisodeImageDialog({ episode: { id, name }, onClose }: EpisodeImageDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.episodeImage.title" defaultMessage="Change image of “{name}”" values={{ name }} />}
        >
            <DialogContent sx={{ height: 640 }}>
                <StillSelection
                    episodeId={id}
                    onSelected={() => {
                        onClose();
                        showSuccess(
                            <FormattedMessage id="library.episodeImage.saved" defaultMessage="Image of “{name}” changed" values={{ name }} />,
                        );
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

function StillSelection({ episodeId, onSelected }: { episodeId: string; onSelected: () => void }) {
    const client = useApolloClient();
    const { data, error, refetch } = useQuery<GQLEpisodeImageQuery, GQLEpisodeImageQueryVariables>(episodeImageQuery, {
        variables: { id: episodeId },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    // Separate, because TMDB can be slow or unavailable
    const available = useQuery<GQLAvailableStillsQuery, GQLAvailableStillsQueryVariables>(availableStillsQuery, {
        variables: { id: episodeId },
        skip: !data?.isMetadataSourceConfigured,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateStill, { loading: isUpdating, error: updateError }] = useMutation<
        GQLUpdateEpisodeStillMutation,
        GQLUpdateEpisodeStillMutationVariables
    >(updateEpisodeStillMutation, { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} });
    const { upload, isUploading, uploadError } = useUploadImage({
        path: `episodes/${episodeId}/still`,
        onUploaded: async () => {
            // Updates the image everywhere in the admin
            await client.query<GQLEpisodeImageQuery, GQLEpisodeImageQueryVariables>({
                query: episodeImageQuery,
                variables: { id: episodeId },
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

    const { isStillLocked, isStillUploaded, stillUrl640 } = data.episode;

    return (
        <ImageSelection
            type="backdrop"
            disabled={isUpdating || isUploading}
            isChosen={isStillLocked}
            changeError={uploadError ?? (updateError && <ApiErrorReason error={updateError} />)}
            uploadedImageUrl={isStillUploaded ? (stillUrl640 ?? undefined) : undefined}
            isUploading={isUploading}
            onUpload={upload}
            onSelect={(path) => updateStill({ variables: { id: episodeId, input: { path } } })}
            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
            images={available.data?.episode.availableStills}
            error={available.error}
            onRetry={() => available.refetch()}
        />
    );
}
