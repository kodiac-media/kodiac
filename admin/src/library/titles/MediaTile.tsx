import { StackLink } from "@dextinity/admin";
import { Video } from "@dextinity/admin-icons";
import { ButtonBase, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { contextMenuArea } from "@src/common/ActionsMenu";
import type { ReactNode } from "react";

type Format = "poster" | "still";

interface LinkProps {
    /** Page of the `StackSwitch` that the image opens */
    pageName: string;
    id: string;
}

interface SelectionProps {
    isSelected: boolean;
    onSelect: () => void;
}

interface BaseProps {
    format: Format;
    name: string;
    imageUrl: string | null;
    /** Shown without an image */
    placeholder?: ReactNode;
    /** Shown on the image */
    badge?: ReactNode;
    /** Line below the name */
    details: ReactNode;
    /** Also opens with a right-click on the tile */
    menu: ReactNode;
}

type MediaTileProps = BaseProps & (LinkProps | SelectionProps);

/** Titles, seasons and episodes look the same. Has to be inside a list, such as `MediaTiles`. */
export function MediaTile({ format, name, imageUrl, placeholder, badge, details, menu, ...action }: MediaTileProps) {
    const image = (
        <>
            {imageUrl ? <Image src={imageUrl} alt="" loading="lazy" /> : placeholder || <Video color="disabled" fontSize="large" />}
            {badge && <Badge>{badge}</Badge>}
        </>
    );
    const sx = { aspectRatio: aspectRatios[format] };

    return (
        <Root {...contextMenuArea}>
            {"onSelect" in action ? (
                <ImageButton aria-label={name} aria-pressed={action.isSelected} onClick={action.onSelect} sx={sx}>
                    {image}
                </ImageButton>
            ) : (
                <ImageButton component={StackLink} pageName={action.pageName} payload={action.id} aria-label={name} sx={sx}>
                    {image}
                </ImageButton>
            )}
            <Caption>
                <Texts>
                    <Typography variant="body2" noWrap title={name}>
                        {name}
                    </Typography>
                    <Typography variant="body2" color="textSecondary" noWrap sx={{ fontWeight: 400 }}>
                        {details}
                    </Typography>
                </Texts>
                <Menu>{menu}</Menu>
            </Caption>
        </Root>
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

const ImageButton = styled(ButtonBase)(({ theme }) => ({
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: theme.spacing(2),
    width: "100%",
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: theme.palette.grey[100],
    color: theme.palette.text.primary,
    "&:hover, &:focus-visible, &[aria-pressed=true]": { outline: `2px solid ${theme.palette.primary.main}` },
    "&[aria-pressed=false]:hover, &[aria-pressed=false]:focus-visible": { outlineColor: theme.palette.grey[300] },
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
