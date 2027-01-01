import { styled } from "@mui/material/styles";
import { ImagePlaceholder, LoadingImage } from "@src/common/LoadingImage";

/** The height follows from the 2:3 format of posters. */
export function TitlePoster({ url, width }: { url: string | null; width: number | string }) {
    return <Root sx={{ width }}>{url ? <LoadingImage src={url} loading="lazy" /> : <ImagePlaceholder />}</Root>;
}

const Root = styled("div")(({ theme }) => ({
    position: "relative",
    flexShrink: 0,
    aspectRatio: "2 / 3",
    overflow: "hidden",
    borderRadius: theme.shape.borderRadius,
}));
