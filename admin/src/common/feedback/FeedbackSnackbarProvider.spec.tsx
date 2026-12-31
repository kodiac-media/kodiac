import { ApolloError } from "@apollo/client";
import { ThemeProvider } from "@mui/material/styles";
import { createTheme } from "@src/theme";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { expect, it } from "vitest";

import { FeedbackSnackbarProvider } from "./FeedbackSnackbarProvider";
import { useFeedbackSnackbar } from "./useFeedbackSnackbar";

function Trigger() {
    const api = useFeedbackSnackbar();
    return (
        <>
            <button onClick={() => api.showSuccess("Library “Movies” deleted")} data-testid="success" />
            <button
                onClick={() => api.showError("Scan failed", new ApolloError({ networkError: new Error("Failed to fetch") }))}
                data-testid="error"
            />
        </>
    );
}

function renderTrigger() {
    render(
        <IntlProvider locale="en" onError={() => {}}>
            <ThemeProvider theme={createTheme([])}>
                <FeedbackSnackbarProvider>
                    <Trigger />
                </FeedbackSnackbarProvider>
            </ThemeProvider>
        </IntlProvider>,
    );
}

it("shows at most three snackbars", async () => {
    renderTrigger();

    for (let i = 0; i < 4; i++) {
        fireEvent.click(screen.getByTestId("success"));
    }

    await waitFor(() => expect(screen.getAllByText("Library “Movies” deleted")).toHaveLength(3));
});

it("shows the reason of an error and focuses the newest snackbar with F8", () => {
    renderTrigger();
    fireEvent.click(screen.getByTestId("error"));

    expect(screen.getByRole("alert")).toHaveTextContent("The server could not be reached.");
    fireEvent.keyDown(document, { key: "F8" });
    expect(screen.getByRole("button", { name: "Details" })).toHaveFocus();
});
