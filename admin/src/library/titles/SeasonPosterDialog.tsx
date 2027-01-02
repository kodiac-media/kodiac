import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { Dialog, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DialogContent } from "@mui/material";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import { FormattedMessage } from "react-intl";

import { ImageSelection } from "./ImageSelection";
import type {
    GQLAvailableSeasonPostersQuery,
    GQLAvailableSeasonPostersQueryVariables,
    GQLSeasonPosterQuery,
    GQLSeasonPosterQueryVariables,
    GQLUpdateSeasonPosterMutation,
    GQLUpdateSeasonPosterMutationVariables,
} from "./SeasonPosterDialog.generated";
import { useUploadImage } from "./useUploadImage";

export const seasonPosterFragment = gql`
    fragment SeasonPosterImages on Season {
        id
        isPosterLocked
        hasUploadedPoster
        posterUrl(width: 320)
    }
`;

const seasonQuery = gql`
    query SeasonPoster($id: ID!) {
        isMetadataSourceConfigured
        season(id: $id) {
            ...SeasonPosterImages
        }
    }
    ${seasonPosterFragment}
`;

const availableImagesQuery = gql`
    query AvailableSeasonPosters($id: ID!) {
        season(id: $id) {
            id
            availablePosters {
                path
                language
                width
                height
                isCurrent
                url(width: 320)
            }
        }
    }
`;

const updateSeasonPosterMutation = gql`
    mutation UpdateSeasonPoster($id: ID!, $input: ImageUpdateInput!) {
        updateSeasonPoster(id: $id, input: $input) {
            ...SeasonPosterImages
        }
    }
    ${seasonPosterFragment}
`;

interface SeasonPosterDialogProps {
    /** `name` includes the title of the series */
    season: { id: string; name: string };
    onClose: () => void;
}

export function SeasonPosterDialog({ season: { id, name }, onClose }: SeasonPosterDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.seasonPoster.title" defaultMessage="Change poster of “{name}”" values={{ name }} />}
        >
            <DialogContent sx={{ height: 640 }}>
                <SeasonPosterSelection
                    id={id}
                    onSelected={() => {
                        onClose();
                        showSuccess(
                            <FormattedMessage id="library.titleImages.posterSaved" defaultMessage="Poster of “{name}” changed" values={{ name }} />,
                        );
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

function SeasonPosterSelection({ id, onSelected }: { id: string; onSelected: () => void }) {
    const client = useApolloClient();
    const { data, error, refetch } = useQuery<GQLSeasonPosterQuery, GQLSeasonPosterQueryVariables>(seasonQuery, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    // Separate, because TMDB can be slow or unavailable
    const available = useQuery<GQLAvailableSeasonPostersQuery, GQLAvailableSeasonPostersQueryVariables>(availableImagesQuery, {
        variables: { id },
        skip: !data?.isMetadataSourceConfigured,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateImage, { loading: isUpdating, error: updateError }] = useMutation<
        GQLUpdateSeasonPosterMutation,
        GQLUpdateSeasonPosterMutationVariables
    >(updateSeasonPosterMutation, { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} });
    const { upload, isUploading, uploadError } = useUploadImage({
        path: `title-images/seasons/${id}/poster`,
        onUploaded: async () => {
            // Updates the image everywhere in the admin
            await client.query<GQLSeasonPosterQuery, GQLSeasonPosterQueryVariables>({
                query: seasonQuery,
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

    const { isPosterLocked, hasUploadedPoster, posterUrl } = data.season;

    return (
        <ImageSelection
            type="poster"
            disabled={isUpdating || isUploading}
            isChosen={isPosterLocked}
            changeError={uploadError ?? (updateError && <ApiErrorReason error={updateError} />)}
            uploadedImageUrl={hasUploadedPoster ? (posterUrl ?? undefined) : undefined}
            isUploading={isUploading}
            onUpload={upload}
            onSelect={(path) => updateImage({ variables: { id, input: { path } } })}
            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
            images={available.data?.season.availablePosters}
            error={available.error}
            onRetry={() => available.refetch()}
        />
    );
}
