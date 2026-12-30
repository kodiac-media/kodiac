import { createDextinityTheme } from "@dextinity/admin";

export const createTheme = (muiLocale: object[]) =>
    createDextinityTheme({ components: { MuiChip: { styleOverrides: { root: { borderRadius: 12 } } } } }, ...muiLocale);
