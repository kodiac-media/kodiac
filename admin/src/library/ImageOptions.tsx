import { Check } from "@dextinity/admin-icons";
import { ButtonBase } from "@mui/material";
import { styled } from "@mui/material/styles";
import { LoadingImage } from "@src/common/LoadingImage";
import type { ReactNode } from "react";

const formats = {
    poster: { aspectRatio: "2 / 3", minWidth: 130 },
    backdrop: { aspectRatio: "16 / 9", minWidth: 220 },
    thumbnail: { aspectRatio: "16 / 9", minWidth: 220 },
    logo: { aspectRatio: "16 / 9", minWidth: 220 },
};

export type ImageFormat = keyof typeof formats;

/** Grid of `ImageOption`s */
export const ImageOptions = styled("div", { shouldForwardProp: (prop) => prop !== "format" })<{ format: ImageFormat }>(({ theme, format }) => ({
    display: "grid",
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${formats[format].minWidth}px), 1fr))`,
    gap: theme.spacing(4),
}));

interface ImageOptionProps {
    format: ImageFormat;
    /** Leave it out if the option is an action */
    isSelected?: boolean;
    disabled: boolean;
    onSelect: () => void;
    image?: { url?: string; alt: string };
    /** Shown on top of the image or instead of it */
    children?: ReactNode;
}

export function ImageOption({ format, isSelected, disabled, onSelect, image, children, ...props }: ImageOptionProps) {
    return (
        // The other props come from a surrounding `Tooltip`
        <Option {...props} format={format} disabled={disabled} aria-pressed={isSelected} onClick={onSelect}>
            {/* Logos are mostly white and transparent */}
            {image && <LoadingImage src={image.url} alt={image.alt} loading="lazy" isDark={format === "logo"} isContained={format === "logo"} />}
            {children}
            {isSelected && <SelectedIcon />}
        </Option>
    );
}

const Option = styled(ButtonBase, { shouldForwardProp: (prop) => prop !== "format" })<{ format: ImageFormat }>(({ theme, format }) => ({
    position: "relative",
    flexDirection: "column",
    width: "100%",
    padding: theme.spacing(2),
    aspectRatio: formats[format].aspectRatio,
    borderRadius: 4,
    backgroundColor: theme.palette.common.white,
    outline: "2px solid transparent",
    "&:hover, &:focus-visible": { outlineColor: theme.palette.grey[300] },
    "&[aria-pressed=true]": { outlineColor: theme.palette.primary.main },
}));

const SelectedIcon = styled(Check)(({ theme }) => ({
    position: "absolute",
    top: theme.spacing(2),
    right: theme.spacing(2),
    padding: 4,
    borderRadius: "50%",
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    fontSize: 24,
}));
