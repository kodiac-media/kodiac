import { Loading } from "@dextinity/admin";
import { Upload } from "@dextinity/admin-icons";
import { Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { type ComponentProps, useRef } from "react";
import { FormattedMessage } from "react-intl";

import { ImageOption } from "./ImageOptions";

interface UploadImageOptionProps extends Pick<ComponentProps<typeof ImageOption>, "format" | "disabled"> {
    isUploading: boolean;
    allowsSvg?: boolean;
    /** The current image, if it was uploaded. A click replaces it. */
    uploadedImageUrl?: string;
    onUpload: (file: File) => void;
}

export function UploadImageOption({ format, disabled, isUploading, allowsSvg = false, uploadedImageUrl, onUpload }: UploadImageOptionProps) {
    const inputRef = useRef<HTMLInputElement>(null);

    return (
        <div>
            <ImageOption
                format={format}
                disabled={disabled}
                isSelected={uploadedImageUrl ? true : undefined}
                onSelect={() => inputRef.current?.click()}
                image={uploadedImageUrl && !isUploading ? { url: uploadedImageUrl, alt: "" } : undefined}
            >
                {isUploading ? (
                    <Loading behavior="fillParent" />
                ) : uploadedImageUrl ? (
                    <ReplaceBar>
                        <Upload fontSize="inherit" />
                        <FormattedMessage id="library.uploadImage.replace" defaultMessage="Replace" />
                    </ReplaceBar>
                ) : (
                    <>
                        <Upload sx={{ marginBottom: 1 }} />
                        <Typography variant="subtitle2">
                            <FormattedMessage id="library.uploadImage" defaultMessage="Upload image" />
                        </Typography>
                        <Typography variant="body2" color="textSecondary">
                            {allowsSvg ? (
                                <FormattedMessage id="library.uploadImage.descriptionWithSvg" defaultMessage="SVG, PNG, WebP or JPEG, up to 20 MB" />
                            ) : (
                                <FormattedMessage id="library.uploadImage.description" defaultMessage="JPEG, PNG or WebP, up to 20 MB" />
                            )}
                        </Typography>
                    </>
                )}
            </ImageOption>
            {uploadedImageUrl && (
                <Typography variant="body2" sx={{ marginTop: 2 }}>
                    <FormattedMessage id="library.uploadImage.uploaded" defaultMessage="Uploaded" />
                </Typography>
            )}
            <input
                ref={inputRef}
                type="file"
                accept={`image/jpeg,image/png,image/webp${allowsSvg ? ",image/svg+xml" : ""}`}
                hidden
                onChange={({ target }) => {
                    const file = target.files?.[0];
                    // Otherwise the same file cannot be chosen again after an error
                    target.value = "";
                    if (file) {
                        onUpload(file);
                    }
                }}
            />
        </div>
    );
}

const ReplaceBar = styled("span")(({ theme }) => ({
    ...theme.typography.subtitle2,
    position: "absolute",
    right: 0,
    bottom: 0,
    left: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing(1),
    padding: theme.spacing(2),
    borderRadius: "0 0 4px 4px",
    // Readable on every image
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    color: theme.palette.common.white,
}));
