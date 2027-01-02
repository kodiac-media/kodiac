import { Alert } from "@dextinity/admin";
import { BlockCategory, type BlockInterface, createBlockSkeleton, useDextinityConfig } from "@dextinity/cms-admin";
import { Typography } from "@mui/material";
import type { LogoBlockData, LogoBlockInput } from "@src/blocks.generated";
import { BlockSection } from "@src/common/blocks/BlockSection";
import kodiacLogo from "@src/common/logo-dark.svg";
import { ImageOption, ImageOptions } from "@src/library/ImageOptions";
import { useUploadImage } from "@src/library/titles/useUploadImage";
import { UploadImageOption } from "@src/library/UploadImageOption";
import { FormattedMessage } from "react-intl";

/** The site shows the logo of Kodiac if there is no image. */
export const LogoBlock: BlockInterface<LogoBlockData, LogoBlockData, LogoBlockInput> = {
    ...createBlockSkeleton(),
    name: "Logo",
    displayName: <FormattedMessage id="logoBlock.displayName" defaultMessage="Logo" />,
    category: BlockCategory.Media,
    defaultValues: () => ({}),
    AdminComponent: function LogoAdminComponent({ state: { imagePath }, updateState }) {
        const { apiUrl } = useDextinityConfig();
        const { upload, isUploading, uploadError } = useUploadImage({
            path: "site-images",
            onUploaded: async (response) => {
                const { path, aspectRatio } = (await response.json()) as { path: string; aspectRatio: number };
                updateState({ imagePath: path, aspectRatio });
            },
        });

        return (
            <BlockSection title={<FormattedMessage id="logoBlock.image" defaultMessage="Image" />}>
                {uploadError && (
                    <Alert severity="error" sx={{ marginBottom: 4 }}>
                        {uploadError}
                    </Alert>
                )}
                <ImageOptions format="logo">
                    <div>
                        <ImageOption
                            format="logo"
                            disabled={isUploading}
                            isSelected={!imagePath}
                            onSelect={() => updateState({})}
                            image={{ url: kodiacLogo, alt: "Kodiac" }}
                        />
                        <Typography variant="body2" sx={{ marginTop: 2 }}>
                            <FormattedMessage id="logoBlock.default" defaultMessage="Logo of Kodiac" />
                        </Typography>
                    </div>
                    <UploadImageOption
                        format="logo"
                        disabled={isUploading}
                        isUploading={isUploading}
                        allowsSvg
                        uploadedImageUrl={imagePath && `${apiUrl}/site-images${imagePath}/640`}
                        onUpload={upload}
                    />
                </ImageOptions>
            </BlockSection>
        );
    },
    previewContent: ({ imagePath }) => [
        {
            type: "text",
            content: imagePath ? (
                <FormattedMessage id="logoBlock.uploaded" defaultMessage="Uploaded image" />
            ) : (
                <FormattedMessage id="logoBlock.default" defaultMessage="Logo of Kodiac" />
            ),
        },
    ],
    extractTextContents: () => [],
};
