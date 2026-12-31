import { Video } from "@dextinity/admin-icons";
import { styled } from "@mui/material/styles";

/** The width is in pixels and fills the parent by default. The height follows from the 2:3 format of posters. */
export function TitlePoster({ url, width }: { url: string | null; width?: number }) {
    return <Root sx={{ width }}>{url ? <Image src={url} alt="" loading="lazy" /> : <Video color="disabled" />}</Root>;
}

const Root = styled("div")(({ theme }) => ({
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    aspectRatio: "2 / 3",
    overflow: "hidden",
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.grey[100],
}));

const Image = styled("img")({
    width: "100%",
    height: "100%",
    objectFit: "cover",
});
