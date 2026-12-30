import { Alert, useSnackbarApi } from "@dextinity/admin";
import { Snackbar } from "@mui/material";
import { type ReactNode, useCallback } from "react";

const DURATION_MS = 5000;

export function useSuccessSnackbar() {
    const { showSnackbar } = useSnackbarApi();

    return useCallback(
        (message: ReactNode) =>
            showSnackbar(
                <Snackbar anchorOrigin={{ vertical: "bottom", horizontal: "right" }} autoHideDuration={DURATION_MS}>
                    <div>
                        <Alert severity="success">{message}</Alert>
                    </div>
                </Snackbar>,
            ),
        [showSnackbar],
    );
}
