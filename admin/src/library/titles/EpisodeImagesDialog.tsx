import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { Dialog, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DialogContent, Tab, Tabs } from "@mui/material";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import type { GQLEpisodeImageType } from "@src/graphql.generated";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import type {
    GQLAvailableEpisodeImagesQuery,
    GQLAvailableEpisodeImagesQueryVariables,
    GQLEpisodeImagesDialogQuery,
    GQLEpisodeImagesDialogQueryVariables,
    GQLUpdateEpisodeImageMutation,
    GQLUpdateEpisodeImageMutationVariables,
} from "./EpisodeImagesDialog.generated";
import { ImageSelection } from "./ImageSelection";
import { useUploadImage } from "./useUploadImage";

export const episodeImagesFragment = gql`
    fragment EpisodeImages on Episode {
        id
        updatedAt
        lockedImages
        uploadedImages
        posterUrl(width: 320)
        stillUrl256: stillUrl(width: 256)
        stillUrl640: stillUrl(width: 640)
        stillUrl1200: stillUrl(width: 1200)
        stillUrl2048: stillUrl(width: 2048)
        stillUrl2560: stillUrl(width: 2560)
        stillUrl3840: stillUrl(width: 3840)
    }
`;

const episodeImagesQuery = gql`
    query EpisodeImagesDialog($id: ID!) {
        isMetadataSourceConfigured
        episode(id: $id) {
            ...EpisodeImages
        }
    }
    ${episodeImagesFragment}
`;

const availableEpisodeImagesQuery = gql`
    query AvailableEpisodeImages($id: ID!, $type: EpisodeImageType!, $width: Int!) {
        episode(id: $id) {
            id
            availableImages(type: $type) {
                path
                language
                width
                height
                isCurrent
                url(width: $width)
            }
        }
    }
`;

const updateEpisodeImageMutation = gql`
    mutation UpdateEpisodeImage($id: ID!, $input: EpisodeImageUpdateInput!) {
        updateEpisodeImage(id: $id, input: $input) {
            ...EpisodeImages
        }
    }
    ${episodeImagesFragment}
`;

interface EpisodeImagesDialogProps {
    /** `name` includes the number */
    episode: { id: string; name: string };
    onClose: () => void;
}

export function EpisodeImagesDialog({ episode: { id, name }, onClose }: EpisodeImagesDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();
    const [type, setType] = useState<GQLEpisodeImageType>("poster");

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.titleImages.title" defaultMessage="Change images of “{name}”" values={{ name }} />}
        >
            <DialogContent sx={{ height: 640 }}>
                <Tabs value={type} onChange={(_, value) => setType(value)} sx={{ marginBottom: 4 }}>
                    <Tab value="poster" label={<FormattedMessage id="library.titleImages.poster" defaultMessage="Poster" />} />
                    <Tab value="still" label={<FormattedMessage id="library.episodeImages.still" defaultMessage="Scene image" />} />
                </Tabs>
                <EpisodeImageSelection
                    key={type}
                    episodeId={id}
                    type={type}
                    onSelected={() => {
                        onClose();
                        showSuccess(
                            type === "poster" ? (
                                <FormattedMessage
                                    id="library.titleImages.posterSaved"
                                    defaultMessage="Poster of “{name}” changed"
                                    values={{ name }}
                                />
                            ) : (
                                <FormattedMessage
                                    id="library.episodeImages.stillSaved"
                                    defaultMessage="Scene image of “{name}” changed"
                                    values={{ name }}
                                />
                            ),
                        );
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

interface EpisodeImageSelectionProps {
    episodeId: string;
    type: GQLEpisodeImageType;
    onSelected: () => void;
}

function EpisodeImageSelection({ episodeId, type, onSelected }: EpisodeImageSelectionProps) {
    const isPoster = type === "poster";
    const client = useApolloClient();
    const { data, error, refetch } = useQuery<GQLEpisodeImagesDialogQuery, GQLEpisodeImagesDialogQueryVariables>(episodeImagesQuery, {
        variables: { id: episodeId },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    // Separate, because TMDB can be slow or unavailable
    const available = useQuery<GQLAvailableEpisodeImagesQuery, GQLAvailableEpisodeImagesQueryVariables>(availableEpisodeImagesQuery, {
        variables: { id: episodeId, type, width: isPoster ? 320 : 640 },
        skip: !data?.isMetadataSourceConfigured,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateImage, { loading: isUpdating, error: updateError }] = useMutation<
        GQLUpdateEpisodeImageMutation,
        GQLUpdateEpisodeImageMutationVariables
    >(updateEpisodeImageMutation, { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} });
    const { upload, isUploading, uploadError } = useUploadImage({
        path: `episodes/${episodeId}/${type}`,
        onUploaded: async () => {
            // Updates the image everywhere in the admin
            await client.query<GQLEpisodeImagesDialogQuery, GQLEpisodeImagesDialogQueryVariables>({
                query: episodeImagesQuery,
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

    const { lockedImages, uploadedImages, posterUrl, stillUrl640 } = data.episode;

    return (
        <ImageSelection
            type={isPoster ? "poster" : "backdrop"}
            automaticDescription={
                isPoster ? <FormattedMessage id="library.episodeImages.automaticPoster" defaultMessage="Poster of the season" /> : undefined
            }
            disabled={isUpdating || isUploading}
            isChosen={lockedImages.includes(type)}
            changeError={uploadError ?? (updateError && <ApiErrorReason error={updateError} />)}
            uploadedImageUrl={uploadedImages.includes(type) ? ((isPoster ? posterUrl : stillUrl640) ?? undefined) : undefined}
            isUploading={isUploading}
            onUpload={upload}
            onSelect={(path) => updateImage({ variables: { id: episodeId, input: { type, path } } })}
            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
            images={available.data?.episode.availableImages}
            error={available.error}
            onRetry={() => available.refetch()}
        />
    );
}
