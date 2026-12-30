import { createDextinityTheme } from "@dextinity/admin";

export const createTheme = (muiLocale: object[]) =>
    createDextinityTheme(
        {
            components: {
                MuiChip: { styleOverrides: { root: { borderRadius: 12 } } },
                // The content scope is only technical, but some Dextinity pages always show an indicator for it
                DextinityAdminToolbar: { styleOverrides: { scopeIndicator: { display: "none" } } },
            },
        },
        ...muiLocale,
    );
