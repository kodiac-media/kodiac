import { StackLink } from "@dextinity/admin";
import { Invisible, Video } from "@dextinity/admin-icons";
import { ButtonBase, Skeleton, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { contextMenuArea } from "@src/common/ActionsMenu";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

type Format = "poster" | "still";

interface MediaTileProps {
    format: Format;
    name: string;
    /** Page of the `StackSwitch` that the image opens */
    pageName: string;
    id: string;
    imageUrl: string | null;
    /** Shown without an image */
    placeholder?: ReactNode;
    /** Shown on the image */
    badge?: ReactNode;
    /** Shown at the top of the image, such as missing episodes */
    hint?: ReactNode;
    /** For a season without any file */
    isImagePale?: boolean;
    /** Line below the name */
    details: ReactNode;
    /** Also opens with a right-click on the tile */
    menu: ReactNode;
}

/** Titles, seasons and episodes look the same. Has to be inside `MediaTiles`. */
export function MediaTile({ format, name, pageName, id, imageUrl, placeholder, badge, hint, isImagePale, details, menu }: MediaTileProps) {
    return (
        <Root {...contextMenuArea}>
            <ImageLink component={StackLink} pageName={pageName} payload={id} aria-label={name} sx={{ aspectRatio: aspectRatios[format] }}>
                {imageUrl ? (
                    <Image src={imageUrl} alt="" loading="lazy" sx={{ opacity: isImagePale ? 0.35 : undefined }} />
                ) : (
                    placeholder || <Video color="disabled" fontSize="large" />
                )}
                {badge && <Badge>{badge}</Badge>}
                {hint && <Hint>{hint}</Hint>}
            </ImageLink>
            <Caption>
                <CaptionTexts name={name} details={details} />
                <Menu>{menu}</Menu>
            </Caption>
        </Root>
    );
}

interface MissingMediaTileProps {
    format: Format;
    name: string;
    details: ReactNode;
}

/** Keeps the place of something without a file, so that the gap is visible. */
export function MissingMediaTile({ format, name, details }: MissingMediaTileProps) {
    return (
        <Root>
            <Gap sx={{ aspectRatio: aspectRatios[format] }}>
                <Invisible color="inherit" />
                <Typography variant="body2">
                    <FormattedMessage id="library.mediaTile.noFile" defaultMessage="No file" />
                </Typography>
            </Gap>
            <Caption>
                <CaptionTexts name={name} details={details} />
            </Caption>
        </Root>
    );
}

/** Keeps the place of a tile while it is loading. */
export function LoadingMediaTile({ format }: { format: Format }) {
    return (
        <Root aria-hidden>
            <Skeleton variant="rectangular" sx={{ height: "auto", aspectRatio: aspectRatios[format], borderRadius: 1 }} />
            <Caption>
                <Texts>
                    <Typography variant="body2">
                        <Skeleton width="80%" />
                    </Typography>
                    <Typography variant="body2">
                        <Skeleton width="50%" />
                    </Typography>
                </Texts>
            </Caption>
        </Root>
    );
}

function CaptionTexts({ name, details }: { name: string; details: ReactNode }) {
    return (
        <Texts>
            <Typography variant="body2" noWrap title={name}>
                {name}
            </Typography>
            <Typography variant="body2" color="textSecondary" noWrap sx={{ fontWeight: 400 }}>
                {details}
            </Typography>
        </Texts>
    );
}

const aspectRatios: Record<Format, string> = { poster: "2 / 3", still: "16 / 9" };
const minWidths: Record<Format, number> = { poster: 140, still: 260 };

export const MediaTiles = styled("ul", { shouldForwardProp: (prop) => prop !== "format" })<{ format: Format }>(({ theme, format }) => ({
    display: "grid",
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minWidths[format]}px), 1fr))`,
    gap: theme.spacing(4),
    margin: 0,
    padding: theme.spacing(4),
    listStyle: "none",
}));

const Root = styled("li")({
    minWidth: 0,
});

const ImageLink = styled(ButtonBase)(({ theme }) => ({
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(2),
    width: "100%",
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: theme.palette.grey[100],
    color: theme.palette.text.primary,
    "&:hover, &:focus-visible": { outline: `2px solid ${theme.palette.primary.main}` },
})) as typeof ButtonBase;

const Image = styled("img")({
    width: "100%",
    height: "100%",
    objectFit: "cover",
});

const Badge = styled("span")(({ theme }) => ({
    ...theme.typography.body2,
    position: "absolute",
    right: theme.spacing(2),
    bottom: theme.spacing(2),
    padding: theme.spacing(0, 1),
    borderRadius: 2,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    color: theme.palette.common.white,
}));

const Hint = styled("span")(({ theme }) => ({
    ...theme.typography.body2,
    position: "absolute",
    top: theme.spacing(2),
    right: theme.spacing(2),
    padding: theme.spacing(0, 2),
    borderRadius: 10,
    // Readable on dark and bright images
    backgroundColor: theme.palette.grey[100],
    boxShadow: "0 0 0 1px rgba(0, 0, 0, 0.25), 0 1px 4px rgba(0, 0, 0, 0.4)",
}));

const Gap = styled("div")(({ theme }) => ({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing(1),
    border: `2px dashed ${theme.palette.grey[200]}`,
    borderRadius: 4,
    color: theme.palette.text.secondary,
}));

const Caption = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "flex-start",
    marginTop: theme.spacing(2),
}));

const Texts = styled("div")({
    flex: 1,
    minWidth: 0,
});

// Aligns the circle that the button shows on hover with the edge of the image
const Menu = styled("div")({
    marginTop: -6,
});
