import { styled } from "@mui/material/styles";
import { monospaceFontFamily } from "@src/theme";

/** For file paths and codecs */
export const MonospaceText = styled("span")({
    fontFamily: monospaceFontFamily,
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.02em",
});
