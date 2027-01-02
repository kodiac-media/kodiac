import { gql, useApolloClient, useMutation, useQuery } from "@apollo/client";
import { Dialog, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DialogContent, Tab, Tabs } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import type { GQLTitleImageType } from "@src/graphql.generated";
import { type ReactNode, useState } from "react";
import { FormattedMessage } from "react-intl";

import type { ImageFormat } from "../ImageOptions";
import { ImageSelection } from "./ImageSelection";
import type {
    GQLAvailableTitleImagesQuery,
    GQLAvailableTitleImagesQueryVariables,
    GQLTitleImagesQuery,
    GQLTitleImagesQueryVariables,
    GQLUpdateTitleImageMutation,
    GQLUpdateTitleImageMutationVariables,
    GQLUploadedTitleQuery,
    GQLUploadedTitleQueryVariables,
} from "./TitleImagesDialog.generated";
import { TitleLogoSelection } from "./TitleLogoSelection";
import { titleMetadataFragment } from "./titleMetadata";
import { TitleThumbnailSelection } from "./TitleThumbnailSelection";
import { useUploadImage } from "./useUploadImage";

const titleImagesQuery = gql`
    query TitleImages($id: ID!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            lockedImages
            uploadedImages
            posterUrl(width: 320)
            backdropUrl640: backdropUrl(width: 640)
        }
    }
`;

const availableTitleImagesQuery = gql`
    query AvailableTitleImages($id: ID!, $type: TitleImageType!, $width: Int!) {
        title(id: $id) {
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

const updateTitleImageMutation = gql`
    mutation UpdateTitleImage($id: ID!, $input: TitleImageUpdateInput!, $language: Language!) {
        updateTitleImage(id: $id, input: $input) {
            ...TitleMetadata
            lockedImages
        }
    }
    ${titleMetadataFragment}
`;

const uploadedTitleQuery = gql`
    query UploadedTitle($id: ID!, $language: Language!) {
        title(id: $id) {
            ...TitleMetadata
            lockedImages
            uploadedImages
        }
    }
    ${titleMetadataFragment}
`;

const previewWidths: Record<GQLTitleImageType, number> = { poster: 320, backdrop: 640 };

interface TitleImagesDialogProps {
    title: { id: string; name: string };
    onClose: () => void;
}

export function TitleImagesDialog({ title: { id, name }, onClose }: TitleImagesDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();
    const [tab, setTab] = useState<ImageFormat>("poster");

    const handleSelected = (message: ReactNode) => {
        onClose();
        showSuccess(message);
    };

    return (
        <Dialog
            open
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.titleImages.title" defaultMessage="Change images of “{name}”" values={{ name }} />}
        >
            <DialogContent sx={{ height: 640 }}>
                <Tabs value={tab} onChange={(_, value) => setTab(value)} sx={{ marginBottom: 4 }}>
                    <Tab value="poster" label={<FormattedMessage id="library.titleImages.poster" defaultMessage="Poster" />} />
                    <Tab value="backdrop" label={<FormattedMessage id="library.titleImages.backdrop" defaultMessage="Background" />} />
                    <Tab value="thumbnail" label={<FormattedMessage id="library.titleImages.thumbnail" defaultMessage="Thumbnail" />} />
                    <Tab value="logo" label={<FormattedMessage id="library.titleImages.logo" defaultMessage="Logo" />} />
                </Tabs>
                {tab === "logo" ? (
                    <TitleLogoSelection
                        titleId={id}
                        onSelected={() =>
                            handleSelected(
                                <FormattedMessage id="library.titleImages.logoSaved" defaultMessage="Logo of “{name}” changed" values={{ name }} />,
                            )
                        }
                    />
                ) : tab === "thumbnail" ? (
                    <TitleThumbnailSelection
                        titleId={id}
                        onSelected={() =>
                            handleSelected(
                                <FormattedMessage
                                    id="library.titleImages.thumbnailSaved"
                                    defaultMessage="Thumbnail of “{name}” changed"
                                    values={{ name }}
                                />,
                            )
                        }
                    />
                ) : (
                    <TitleImageSelection
                        key={tab}
                        titleId={id}
                        type={tab}
                        onSelected={() =>
                            handleSelected(
                                tab === "poster" ? (
                                    <FormattedMessage
                                        id="library.titleImages.posterSaved"
                                        defaultMessage="Poster of “{name}” changed"
                                        values={{ name }}
                                    />
                                ) : (
                                    <FormattedMessage
                                        id="library.titleImages.backdropSaved"
                                        defaultMessage="Background of “{name}” changed"
                                        values={{ name }}
                                    />
                                ),
                            )
                        }
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

interface TitleImageSelectionProps {
    titleId: string;
    type: GQLTitleImageType;
    onSelected: () => void;
}

function TitleImageSelection({ titleId, type, onSelected }: TitleImageSelectionProps) {
    const { language } = useAdminLanguage();
    const client = useApolloClient();
    const { data, error, refetch } = useQuery<GQLTitleImagesQuery, GQLTitleImagesQueryVariables>(titleImagesQuery, {
        variables: { id: titleId },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    // Separate, because TMDB can be slow or unavailable
    const available = useQuery<GQLAvailableTitleImagesQuery, GQLAvailableTitleImagesQueryVariables>(availableTitleImagesQuery, {
        variables: { id: titleId, type, width: previewWidths[type] },
        skip: !data?.isMetadataSourceConfigured,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateImage, { loading: isUpdating, error: updateError }] = useMutation<GQLUpdateTitleImageMutation, GQLUpdateTitleImageMutationVariables>(
        updateTitleImageMutation,
        { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} },
    );
    const { upload, isUploading, uploadError } = useUploadImage({
        path: `title-images/${titleId}/${type}`,
        onUploaded: async () => {
            // Updates the image everywhere in the admin
            await client.query<GQLUploadedTitleQuery, GQLUploadedTitleQueryVariables>({
                query: uploadedTitleQuery,
                variables: { id: titleId, language },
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

    const { lockedImages, uploadedImages, posterUrl, backdropUrl640 } = data.title;

    return (
        <ImageSelection
            type={type}
            disabled={isUpdating || isUploading}
            isChosen={lockedImages.includes(type)}
            changeError={uploadError ?? (updateError && <ApiErrorReason error={updateError} />)}
            uploadedImageUrl={uploadedImages.includes(type) ? ((type === "poster" ? posterUrl : backdropUrl640) ?? undefined) : undefined}
            isUploading={isUploading}
            onUpload={upload}
            onSelect={(path) => updateImage({ variables: { id: titleId, input: { type, path }, language } })}
            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
            images={available.data?.title.availableImages}
            error={available.error}
            onRetry={() => available.refetch()}
        />
    );
}
