import { gql } from "@apollo/client";
import { Video } from "@dextinity/admin-icons";
import { Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { displayFontFamily } from "@src/theme";

import type { GQLLibraryBannerFragment } from "./LibraryBanner.generated";

export const libraryBannerFragment = gql`
    fragment LibraryBanner on Library {
        name
        bannerTitle {
            id
            backdropUrl(width: 1080)
        }
    }
`;

export function LibraryBanner({ library: { name, bannerTitle } }: { library: GQLLibraryBannerFragment }) {
    return (
        <Root>
            {bannerTitle?.backdropUrl ? <Backdrop src={bannerTitle.backdropUrl} alt="" loading="lazy" /> : <Placeholder />}
            <Name variant="h2">{name}</Name>
        </Root>
    );
}

const Root = styled("div")(({ theme }) => ({
    position: "relative",
    display: "flex",
    alignItems: "flex-end",
    flexShrink: 0,
    overflow: "hidden",
    aspectRatio: "21 / 9",
    backgroundColor: theme.palette.grey[900],
}));

const Backdrop = styled("img")({
    position: "absolute",
    width: "100%",
    height: "100%",
    objectFit: "cover",
    // Faces are mostly in the upper half
    objectPosition: "50% 30%",
});

const Placeholder = styled(Video)(({ theme }) => ({
    position: "absolute",
    right: theme.spacing(4),
    top: "50%",
    fontSize: 120,
    color: theme.palette.common.white,
    opacity: 0.08,
    transform: "translateY(-50%)",
}));

const Name = styled(Typography)(({ theme }) => ({
    position: "relative",
    width: "100%",
    padding: theme.spacing(12, 4, 3),
    // Keeps the name readable on bright images
    background: "linear-gradient(transparent, rgb(0 0 0 / 80%))",
    color: theme.palette.common.white,
    fontFamily: displayFontFamily,
    fontSize: 34,
    fontWeight: 700,
    lineHeight: 1.1,
    overflowWrap: "anywhere",
})) as typeof Typography;
