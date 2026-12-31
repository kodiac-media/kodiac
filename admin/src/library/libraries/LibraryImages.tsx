import { gql } from "@apollo/client";
import { Video } from "@dextinity/admin-icons";
import { styled } from "@mui/material/styles";

import type { GQLLibraryImagesFragment } from "./LibraryImages.generated";

const MAX_BACKDROPS = 3;

export const libraryImagesFragment = gql`
    fragment LibraryImages on Library {
        recentTitles(limit: 5) {
            id
            posterUrl(width: 256)
            backdropUrl(width: 828)
        }
    }
`;

/** Always fills the same area. Few titles show their backdrop, because it is wide enough for the larger space. */
export function LibraryImages({ library: { recentTitles } }: { library: GQLLibraryImagesFragment }) {
    const hasBackdrops = recentTitles.length <= MAX_BACKDROPS;

    return (
        <Root>
            {recentTitles.map(({ id, posterUrl, backdropUrl }) =>
                hasBackdrops && !backdropUrl ? (
                    <Image key={id} src={posterUrl ?? undefined} alt="" loading="lazy" sx={{ objectFit: "contain" }} />
                ) : (
                    <Image key={id} src={(hasBackdrops ? backdropUrl : posterUrl) ?? undefined} alt="" loading="lazy" />
                ),
            )}
            {recentTitles.length === 0 && <Video color="disabled" />}
        </Root>
    );
}

const Root = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    // Five posters in the format 2:3
    aspectRatio: "10 / 3",
    flexShrink: 0,
    // Without it, the images would make the area higher
    overflow: "hidden",
    backgroundColor: theme.palette.grey[100],
    "& > .MuiSvgIcon-root": { fontSize: 32 },
}));

const Image = styled("img")({
    flex: "1 1 0",
    minWidth: 0,
    minHeight: 0,
    alignSelf: "stretch",
    objectFit: "cover",
    // Faces are mostly in the upper half
    objectPosition: "50% 30%",
});
