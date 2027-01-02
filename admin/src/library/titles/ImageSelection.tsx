import type { ApolloError } from "@apollo/client";
import { Alert, Loading } from "@dextinity/admin";
import { ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { QueryError } from "@src/common/QueryError";
import { type ReactNode, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { type ImageFormat, ImageOption, ImageOptions } from "../ImageOptions";
import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { getLanguageName } from "../streamLanguages";
import { UploadImageOption } from "../UploadImageOption";
import { sortImages } from "./sortImages";

const ALL_LANGUAGES = "all";
const NO_LANGUAGE = "none";

interface AvailableImage {
    path: string;
    language: string | null;
    width: number;
    height: number;
    isCurrent: boolean;
    url: string;
}

interface AvailableImagesProps {
    /** `null` without an entry in TMDB, `undefined` while loading */
    images: AvailableImage[] | null | undefined;
    error?: ApolloError;
    onRetry: () => void;
    type: ImageFormat;
    disabled: boolean;
    /** Whether the current image was chosen manually */
    isChosen: boolean;
    onSelect: (path: string) => void;
    /** Language of the images that come first, by default the one of the admin */
    preferredLanguage?: string;
}

interface ImageSelectionProps extends Omit<AvailableImagesProps, "onSelect"> {
    isMetadataSourceConfigured: boolean;
    uploadedImageUrl?: string;
    isUploading: boolean;
    /** Reason why the last change failed */
    changeError?: ReactNode;
    /** `null` is "Automatic" */
    onSelect: (path: string | null) => void;
    onUpload: (file: File) => void;
}

/** Content of a dialog that changes an image of a title, season or episode. Scene images of episodes have the type `backdrop`. */
export function ImageSelection({
    isMetadataSourceConfigured,
    uploadedImageUrl,
    isUploading,
    changeError,
    onUpload,
    ...availableImagesProps
}: ImageSelectionProps) {
    const { type, disabled, isChosen, onSelect } = availableImagesProps;

    return (
        <>
            {changeError && (
                <Alert severity="error" sx={{ marginBottom: 4 }}>
                    {changeError}
                </Alert>
            )}
            <ImageOptions format={type}>
                <ImageOption format={type} disabled={disabled} isSelected={!isChosen} onSelect={() => onSelect(null)}>
                    <Typography variant="subtitle2">
                        <FormattedMessage id="library.titleImages.automatic" defaultMessage="Automatic" />
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                        {type === "logo" ? (
                            <FormattedMessage
                                id="library.titleImages.automaticLogo.description"
                                defaultMessage="A logo chosen for another language if the title is the same, otherwise the one from TMDB"
                            />
                        ) : type === "thumbnail" ? (
                            <FormattedMessage
                                id="library.titleImages.automaticThumbnail.description"
                                defaultMessage="An image with the title from TMDB, otherwise the background with the logo"
                            />
                        ) : (
                            <FormattedMessage id="library.titleImages.automatic.description" defaultMessage="Always the image from TMDB" />
                        )}
                    </Typography>
                </ImageOption>
                <UploadImageOption
                    format={type}
                    disabled={disabled}
                    isUploading={isUploading}
                    uploadedImageUrl={uploadedImageUrl}
                    onUpload={onUpload}
                />
            </ImageOptions>
            <AvailableImagesArea>
                {isMetadataSourceConfigured ? <AvailableImages {...availableImagesProps} /> : <MetadataSourceMissingAlert />}
            </AvailableImagesArea>
        </>
    );
}

function AvailableImages({ images: availableImages, error, onRetry, type, disabled, isChosen, onSelect, preferredLanguage }: AvailableImagesProps) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const [filter, setFilter] = useState(ALL_LANGUAGES);
    if (error) {
        return <QueryError error={error} onRetry={onRetry} />;
    }
    if (availableImages === undefined) {
        return <Loading behavior="fillParent" />;
    }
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

    if (availableImages.length === 0) {
        return (
            <Alert severity="info">
                {type === "thumbnail" ? (
                    <FormattedMessage id="library.titleImages.emptyThumbnail" defaultMessage="TMDB has no landscape images with the title yet." />
                ) : (
                    <FormattedMessage id="library.titleImages.empty" defaultMessage="TMDB has no images yet." />
                )}
            </Alert>
        );
    }

    const images = sortImages(availableImages, type, preferredLanguage ?? language).map((image) => ({
        ...image,
        filterValue: image.language ?? NO_LANGUAGE,
    }));
    const filterValues = [...new Set(images.map(({ filterValue }) => filterValue))];
    const getFilterLabel = (value: string) => {
        if (value !== NO_LANGUAGE) {
            return getLanguageName(value, language);
        }
        // Logos without a language can still have text
        return type === "logo" ? (
            <FormattedMessage id="library.titleImages.noLanguage" defaultMessage="No language" />
        ) : (
            <FormattedMessage id="library.titleImages.noText" defaultMessage="Without text" />
        );
    };

    return (
        <>
            {/* Thumbnails and logos are already sorted by the selected language */}
            {type !== "thumbnail" && type !== "logo" && filterValues.length > 1 && (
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
        </>
    );
}

const AvailableImagesArea = styled("section")(({ theme }) => ({
    marginTop: theme.spacing(6),
}));
