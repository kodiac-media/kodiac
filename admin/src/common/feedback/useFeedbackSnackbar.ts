import { createContext, type ReactNode, useContext } from "react";

export interface Feedback {
    message: ReactNode;
    /** Makes the snackbar red. The reason is shown below the message. */
    error?: unknown;
    /** Makes the snackbar red, for actions that failed without an error of a request */
    reason?: ReactNode;
}

interface FeedbackSnackbarApi {
    showSuccess: (message: ReactNode) => void;
    /** Run the request with `LocalErrorScopeApolloContext`, otherwise the error is also shown in a dialog. */
    showError: (message: ReactNode, error: unknown) => void;
    showFailure: (message: ReactNode, reason: ReactNode) => void;
}

export const FeedbackSnackbarContext = createContext<FeedbackSnackbarApi | undefined>(undefined);

export function useFeedbackSnackbar(): FeedbackSnackbarApi {
    const api = useContext(FeedbackSnackbarContext);
    if (!api) {
        throw new Error("useFeedbackSnackbar needs a FeedbackSnackbarProvider above it.");
    }
    return api;
}
