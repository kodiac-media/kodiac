import { gql, useMutation, useQuery } from "@apollo/client";
import { Alert, Dialog, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DialogContent, Tab, Tabs, Typography } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import type { GQLTitleImageType } from "@src/graphql.generated";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { ImageOption, ImageOptions } from "../ImageOptions";
import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { getLanguageName } from "../streamLanguages";
import { sortImages } from "./sortImages";
import type {
    GQLTitleImagesQuery,
    GQLTitleImagesQueryVariables,
    GQLUpdateTitleImageMutation,
    GQLUpdateTitleImageMutationVariables,
} from "./TitleImagesDialog.generated";
import { titleMetadataFragment } from "./titleMetadata";

const titleImagesQuery = gql`
    query TitleImages($id: ID!, $type: TitleImageType!, $width: Int!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            lockedImages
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

const previewWidths: Record<GQLTitleImageType, number> = { poster: 320, backdrop: 640 };

interface TitleImagesDialogProps {
    title: { id: string; name: string };
    onClose: () => void;
}

export function TitleImagesDialog({ title: { id, name }, onClose }: TitleImagesDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();
    const [type, setType] = useState<GQLTitleImageType>("poster");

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
                    <Tab value="backdrop" label={<FormattedMessage id="library.titleImages.backdrop" defaultMessage="Background" />} />
                </Tabs>
                <ImageSelection
                    key={type}
                    titleId={id}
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
                                    id="library.titleImages.backdropSaved"
                                    defaultMessage="Background of “{name}” changed"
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

function ImageSelection({ titleId, type, onSelected }: { titleId: string; type: GQLTitleImageType; onSelected: () => void }) {
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLTitleImagesQuery, GQLTitleImagesQueryVariables>(titleImagesQuery, {
        variables: { id: titleId, type, width: previewWidths[type] },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateImage, { loading: isSaving, error: saveError }] = useMutation<GQLUpdateTitleImageMutation, GQLUpdateTitleImageMutationVariables>(
        updateTitleImageMutation,
        { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} },
    );

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!data) {
        return <Loading behavior="fillParent" />;
    }
    if (!data.isMetadataSourceConfigured) {
        return <MetadataSourceMissingAlert />;
    }
    const { availableImages, lockedImages } = data.title;
    if (!availableImages) {
        return (
            <Alert severity="info">
                <FormattedMessage
                    id="library.titleImages.notAssigned"
                    defaultMessage="Images are available after the title is assigned to an entry on TMDB."
                />
            </Alert>
        );
    }

    const isChosen = lockedImages.includes(type);
    const select = (path: string | null) => updateImage({ variables: { id: titleId, input: { type, path }, language } });

    return (
        <>
            {saveError && (
                <Alert severity="error" sx={{ marginBottom: 4 }}>
                    <ApiErrorReason error={saveError} />
                </Alert>
            )}
            <ImageOptions format={type}>
                <ImageOption format={type} disabled={isSaving} isSelected={!isChosen} onSelect={() => select(null)}>
                    <Typography variant="subtitle2">
                        <FormattedMessage id="library.titleImages.automatic" defaultMessage="Automatic" />
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                        <FormattedMessage id="library.titleImages.automatic.description" defaultMessage="Always the image from TMDB" />
                    </Typography>
                </ImageOption>
                {sortImages(availableImages, type, language).map(({ path, language: imageLanguage, width, height, isCurrent, url }) => {
                    const languageName = imageLanguage ? (
                        getLanguageName(imageLanguage, language)
                    ) : (
                        <FormattedMessage id="library.titleImages.noText" defaultMessage="Without text" />
                    );
                    return (
                        <div key={path}>
                            <ImageOption
                                format={type}
                                disabled={isSaving}
                                isSelected={isChosen && isCurrent}
                                onSelect={() => select(path)}
                                image={{ url, alt: `${width} × ${height}` }}
                            />
                            <Typography variant="body2" sx={{ marginTop: 2 }}>
                                {languageName}
                            </Typography>
                            <Typography variant="body2" color="textSecondary">
                                {`${width} × ${height}`}
                            </Typography>
                        </div>
                    );
                })}
            </ImageOptions>
            <Typography variant="body2" color="textSecondary" sx={{ marginTop: 4 }}>
                <FormattedMessage id="library.tmdbNotice" defaultMessage="This product uses the TMDB API but is not endorsed or certified by TMDB." />
            </Typography>
        </>
    );
}
