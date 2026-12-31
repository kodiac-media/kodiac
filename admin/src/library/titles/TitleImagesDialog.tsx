import { gql, useMutation, useQuery } from "@apollo/client";
import { Alert, Dialog, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { DialogContent, Tab, Tabs, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import type { GQLTitleImageType } from "@src/graphql.generated";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { ImageOption, ImageOptions } from "../ImageOptions";
import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { getLanguageName } from "../streamLanguages";
import { UploadImageOption } from "../UploadImageOption";
import { sortImages } from "./sortImages";
import type {
    GQLAvailableTitleImagesQuery,
    GQLAvailableTitleImagesQueryVariables,
    GQLTitleImagesQuery,
    GQLTitleImagesQueryVariables,
    GQLUpdateTitleImageMutation,
    GQLUpdateTitleImageMutationVariables,
} from "./TitleImagesDialog.generated";
import { titleMetadataFragment } from "./titleMetadata";
import { useUploadTitleImage } from "./useUploadTitleImage";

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

const ALL_LANGUAGES = "all";
const NO_TEXT = "none";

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

interface ImageSelectionProps {
    titleId: string;
    type: GQLTitleImageType;
    onSelected: () => void;
}

function ImageSelection({ titleId, type, onSelected }: ImageSelectionProps) {
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLTitleImagesQuery, GQLTitleImagesQueryVariables>(titleImagesQuery, {
        variables: { id: titleId },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateImage, { loading: isUpdating, error: updateError }] = useMutation<GQLUpdateTitleImageMutation, GQLUpdateTitleImageMutationVariables>(
        updateTitleImageMutation,
        { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} },
    );
    const { upload, isUploading, uploadError } = useUploadTitleImage({ titleId, type, onUploaded: onSelected });

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!data) {
        return <Loading behavior="fillParent" />;
    }

    const { lockedImages, uploadedImages, posterUrl, backdropUrl640 } = data.title;
    const isChosen = lockedImages.includes(type);
    const isUploaded = uploadedImages.includes(type);
    const isSaving = isUpdating || isUploading;
    const select = (path: string | null) => updateImage({ variables: { id: titleId, input: { type, path }, language } });

    return (
        <>
            {(uploadError || updateError) && (
                <Alert severity="error" sx={{ marginBottom: 4 }}>
                    {uploadError ?? <ApiErrorReason error={updateError} />}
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
                <UploadImageOption format={type} disabled={isSaving} isUploading={isUploading} onUpload={upload} />
                {isUploaded && (
                    <div>
                        <ImageOption
                            format={type}
                            disabled={isSaving}
                            isSelected
                            onSelect={onSelected}
                            image={{ url: (type === "poster" ? posterUrl : backdropUrl640) ?? undefined, alt: "" }}
                        />
                        <Typography variant="body2" sx={{ marginTop: 2 }}>
                            <FormattedMessage id="library.titleImages.uploaded" defaultMessage="Uploaded" />
                        </Typography>
                    </div>
                )}
            </ImageOptions>
            <AvailableImagesArea>
                {data.isMetadataSourceConfigured ? (
                    <AvailableImages titleId={titleId} type={type} disabled={isSaving} isChosen={isChosen} onSelect={select} />
                ) : (
                    <MetadataSourceMissingAlert />
                )}
            </AvailableImagesArea>
        </>
    );
}

interface AvailableImagesProps {
    titleId: string;
    type: GQLTitleImageType;
    disabled: boolean;
    isChosen: boolean;
    onSelect: (path: string) => void;
}

function AvailableImages({ titleId, type, disabled, isChosen, onSelect }: AvailableImagesProps) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const [filter, setFilter] = useState(ALL_LANGUAGES);
    const { data, error, refetch } = useQuery<GQLAvailableTitleImagesQuery, GQLAvailableTitleImagesQueryVariables>(availableTitleImagesQuery, {
        variables: { id: titleId, type, width: previewWidths[type] },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!data) {
        return <Loading behavior="fillParent" />;
    }
    const { availableImages } = data.title;
    if (!availableImages) {
        return (
            <Alert severity="info">
                <FormattedMessage
                    id="library.titleImages.notAssigned"
                    defaultMessage="TMDB offers images after the title is assigned to an entry there."
                />
            </Alert>
        );
    }

    const images = sortImages(availableImages, type, language).map((image) => ({ ...image, filterValue: image.language ?? NO_TEXT }));
    const filterValues = [...new Set(images.map(({ filterValue }) => filterValue))];
    const getFilterLabel = (value: string) =>
        value === NO_TEXT ? <FormattedMessage id="library.titleImages.noText" defaultMessage="Without text" /> : getLanguageName(value, language);

    return (
        <>
            {filterValues.length > 1 && (
                <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={filter}
                    // The value is `null` when the active button is clicked
                    onChange={(_, value: string | null) => value && setFilter(value)}
                    aria-label={intl.formatMessage({ id: "library.titleImages.filter", defaultMessage: "Filter by language" })}
                    sx={{ flexWrap: "wrap", marginBottom: 4, backgroundColor: "transparent" }}
                >
                    <ToggleButton value={ALL_LANGUAGES}>
                        <FormattedMessage id="library.titleImages.allLanguages" defaultMessage="All" />
                    </ToggleButton>
                    {filterValues.map((value) => (
                        <ToggleButton key={value} value={value}>
                            {getFilterLabel(value)}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            )}
            <ImageOptions format={type}>
                {images
                    .filter(({ filterValue }) => [ALL_LANGUAGES, filterValue].includes(filter))
                    .map(({ path, filterValue, width, height, isCurrent, url }) => (
                        <div key={path}>
                            <ImageOption
                                format={type}
                                disabled={disabled}
                                isSelected={isChosen && isCurrent}
                                onSelect={() => onSelect(path)}
                                image={{ url, alt: `${width} × ${height}` }}
                            />
                            <Typography variant="body2" sx={{ marginTop: 2 }}>
                                {getFilterLabel(filterValue)}
                            </Typography>
                            <Typography variant="body2" color="textSecondary">
                                {`${width} × ${height}`}
                            </Typography>
                        </div>
                    ))}
            </ImageOptions>
            <Typography variant="body2" color="textSecondary" sx={{ marginTop: 4 }}>
                <FormattedMessage id="library.tmdbNotice" defaultMessage="This product uses the TMDB API but is not endorsed or certified by TMDB." />
            </Typography>
        </>
    );
}

const AvailableImagesArea = styled("section")(({ theme }) => ({
    marginTop: theme.spacing(6),
}));
