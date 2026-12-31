import { breakpointsOptions, createDextinityTheme } from "@dextinity/admin";
import { createTheme as createMuiTheme } from "@mui/material/styles";
import type {} from "@mui/x-data-grid/themeAugmentation";

const fontFamily = "'Plus Jakarta Sans Variable', Helvetica, Arial, sans-serif";
export const displayFontFamily = "'Outfit Variable', Helvetica, Arial, sans-serif";
export const monospaceFontFamily = "'JetBrains Mono Variable', Menlo, Consolas, monospace";

const { breakpoints } = createMuiTheme({ breakpoints: breakpointsOptions });

const heading = { fontFamily, fontWeight: 700, letterSpacing: "-0.01em" };

export const createTheme = (muiLocale: object[]) =>
    createDextinityTheme(
        {
            palette: {
                primary: { light: "#00F562", main: "#00D956", dark: "#00A843", contrastText: "#0E1012" },
            },
            typography: {
                fontFamily,
                h1: heading,
                h2: heading,
                h3: heading,
                h4: { ...heading, fontSize: 18, lineHeight: 1.25, [breakpoints.up("md")]: { fontSize: 22, lineHeight: 1.25 } },
                h5: heading,
                h6: heading,
                body1: { fontFamily, fontSize: 15, lineHeight: 1.55, fontWeight: 400 },
                body2: { fontFamily, fontSize: 14, lineHeight: 1.45, fontWeight: 500 },
                caption: { fontFamily, fontWeight: 400 },
                subtitle1: { fontFamily },
                subtitle2: { fontFamily },
                overline: { fontFamily, lineHeight: 1.35, fontWeight: 700 },
                button: { fontFamily, fontSize: 14, fontWeight: 600 },
                list: { fontFamily },
                listItem: { fontFamily, fontSize: 15, lineHeight: 1.55, fontWeight: 400 },
            },
            components: {
                MuiButton: {
                    styleOverrides: {
                        root: {
                            fontSize: 14,
                            fontWeight: 600,
                            // The theme of Dextinity also shows the outline after a click, but only the keyboard needs it
                            "&:focus:not(:focus-visible)": { outline: "none" },
                        },
                    },
                },
                // Browsers don't inherit the font in buttons, for example in the title of a field set
                MuiButtonBase: { styleOverrides: { root: { fontFamily } } },
                MuiChip: { styleOverrides: { root: { borderRadius: 12 }, label: { fontWeight: 600 } } },
                MuiDataGrid: { styleOverrides: { root: { fontWeight: 500, fontVariantNumeric: "tabular-nums" } } },
                MuiFormHelperText: { styleOverrides: { root: { fontWeight: 400 } } },
                MuiLink: { styleOverrides: { root: { fontWeight: "inherit" } } },
                MuiListItem: { styleOverrides: { root: { fontWeight: 500 } } },
                MuiListItemButton: { styleOverrides: { root: { fontWeight: 500 } } },
                MuiMenuItem: { styleOverrides: { root: { fontWeight: 500 } } },
                // The content scope is only technical, but some Dextinity pages always show an indicator for it
                DextinityAdminToolbar: { styleOverrides: { scopeIndicator: { display: "none" } } },
            },
        },
        ...muiLocale,
    );
