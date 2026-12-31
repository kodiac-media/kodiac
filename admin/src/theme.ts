import { breakpointsOptions, createDextinityTheme } from "@dextinity/admin";
import { createTheme as createMuiTheme } from "@mui/material/styles";
import type {} from "@mui/x-data-grid/themeAugmentation";
import type {} from "@mui/x-date-pickers/themeAugmentation";

const fontFamily = "'Plus Jakarta Sans Variable', Helvetica, Arial, sans-serif";
export const monospaceFontFamily = "'JetBrains Mono Variable', Menlo, Consolas, monospace";

const ink = "#041208";
const brightPrimary = "#00F562";
const focusColor = "#1E78EB";

const grey = {
    50: "#F3F7F4",
    100: "#E4ECE7",
    200: "#C9D6CE",
    300: "#A7B9AE",
    400: "#889C90",
    500: "#6B7F73",
    600: "#506257",
    700: "#35443B",
    800: "#1D2821",
    900: "#0B140E",
    // Dextinity uses these two for the title of dialogs and cards, and for the header
    A200: "#1D2821",
    A400: "#0B140E",
};

const filledPrimaryStyles = {
    color: ink,
    backgroundColor: brightPrimary,
    border: "1px solid #00A843",
    "&:hover": { backgroundColor: "#00D956", borderColor: "#00A843" },
    "&:focus": { backgroundColor: brightPrimary, outlineColor: focusColor },
};

const { breakpoints } = createMuiTheme({ breakpoints: breakpointsOptions });

const heading = { fontFamily, fontWeight: 700, letterSpacing: "-0.01em" };

export const createTheme = (muiLocale: object[]) =>
    createDextinityTheme(
        {
            palette: {
                // The brand green #00FF66 is not legible on white. Dextinity uses `main` for text and icons, so only filled buttons are bright.
                primary: { light: "#00A843", main: "#007D32", dark: "#005C25", contrastText: "#FFFFFF" },
                secondary: { light: grey[700], main: grey[800], dark: grey[900], contrastText: "#FFFFFF" },
                error: { light: "#FF6B7E", main: "#D91B38", dark: "#991025", contrastText: "#FFFFFF" },
                warning: { light: "#FFD05B", main: "#FFB000", dark: "#8F5900", contrastText: "#0E1012" },
                info: { light: "#5CC8FF", main: "#0369A1", dark: "#024970", contrastText: "#FFFFFF" },
                success: { light: "#2DD4BF", main: "#0B7A75", dark: "#065450", contrastText: "#FFFFFF" },
                grey,
                divider: grey[100],
                text: { primary: grey[900], secondary: grey[600], disabled: grey[400] },
                background: { default: grey[50] },
                action: { active: grey[600], disabled: grey[300] },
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
                caption: { fontFamily, fontSize: 12, lineHeight: 1.35, fontWeight: 600 },
                subtitle1: { fontFamily },
                subtitle2: { fontFamily },
                overline: { fontFamily, lineHeight: 1.35, fontWeight: 700 },
                button: { fontFamily, fontSize: 14, fontWeight: 600 },
                list: { fontFamily },
                listItem: { fontFamily, fontSize: 15, lineHeight: 1.55, fontWeight: 400 },
            },
            shape: { borderRadius: 6 },
            components: {
                MuiAlert: { styleOverrides: { outlined: { borderRadius: 6 } } },
                MuiButton: {
                    styleOverrides: {
                        root: { fontSize: 14, fontWeight: 600 },
                        text: { borderRadius: 6, "&:focus": { outlineColor: focusColor } },
                        contained: { borderRadius: 6, "&:focus": { outlineColor: focusColor } },
                        containedPrimary: { ...filledPrimaryStyles, "&.Mui-disabled": { color: grey[400], borderColor: grey[200] } },
                        outlined: { borderRadius: 6, borderColor: grey[500], ":focus": { borderColor: focusColor } },
                    },
                },
                // Browsers don't inherit the font in buttons, for example in the title of a field set
                MuiButtonBase: { styleOverrides: { root: { fontFamily } } },
                MuiCard: { styleOverrides: { root: { borderRadius: 12, overflow: "hidden" } } },
                MuiChip: {
                    styleOverrides: {
                        root: { borderRadius: 12 },
                        label: { fontWeight: 600 },
                        colorPrimary: ({ ownerState }) => (ownerState.variant === "filled" ? { color: ink, backgroundColor: brightPrimary } : {}),
                    },
                },
                MuiDataGrid: { styleOverrides: { root: { fontWeight: 500, fontVariantNumeric: "tabular-nums" } } },
                MuiDialog: { styleOverrides: { paper: { borderRadius: 12 } } },
                MuiFormHelperText: { styleOverrides: { root: { color: grey[600], fontWeight: 500 } } },
                MuiInputBase: { styleOverrides: { root: { borderRadius: 6, borderColor: grey[500] } } },
                MuiLink: { styleOverrides: { root: { fontWeight: "inherit" } } },
                MuiListItem: { styleOverrides: { root: { fontWeight: 500 } } },
                MuiListItemButton: { styleOverrides: { root: { fontWeight: 500 } } },
                MuiMenuItem: { styleOverrides: { root: { fontWeight: 500 } } },
                MuiPickersInputBase: { styleOverrides: { root: { borderRadius: 6, borderColor: grey[500] } } },
                DextinityAdminClearInputAdornment: { styleOverrides: { buttonBase: { color: grey[600] } } },
                DextinityAdminDataGridPaginationActions: { styleOverrides: { pageOf: { color: grey[600] } } },
                DextinityAdminFormFieldContainer: {
                    styleOverrides: { helperText: { color: grey[600] }, secondaryHelperText: { color: grey[600] } },
                },
                DextinityAdminGridCellContent: { styleOverrides: { secondaryText: { color: grey[600] } } },
                // The content scope is only technical, but some Dextinity pages always show an indicator for it
                DextinityAdminToolbar: { styleOverrides: { scopeIndicator: { display: "none" } } },
                DextinityAdminToolbarActionButton: {
                    styleOverrides: { root: ({ ownerState }) => (ownerState.variant === "contained" ? filledPrimaryStyles : {}) },
                },
            },
        },
        ...muiLocale,
    );
