import { ThemeProvider } from "@mui/material/styles";
import { createTheme } from "@src/theme";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { describe, expect, it, vi } from "vitest";

import { AdminLanguageSelect } from "./AdminLanguageSelect";

function renderSelect() {
    const onChange = vi.fn();
    render(
        <IntlProvider locale="en" onError={() => {}}>
            <ThemeProvider theme={createTheme([])}>
                <AdminLanguageSelect languages={["de", "en"]} value="de" onChange={onChange} />
            </ThemeProvider>
        </IntlProvider>,
    );
    const button = screen.getByRole("button", { name: "Admin language: Deutsch" });
    fireEvent.click(button);
    return { button, onChange };
}

describe("AdminLanguageSelect", () => {
    it("names each language in itself and marks the active one", () => {
        renderSelect();

        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Deutsch", "English"]);
        expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Deutsch");
    });

    it("reports the chosen language and closes", async () => {
        const { onChange } = renderSelect();

        fireEvent.click(screen.getByRole("option", { name: "English" }));

        expect(onChange).toHaveBeenCalledExactlyOnceWith("en");
        await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    });

    it("closes with the Tab key without a change", async () => {
        const { onChange } = renderSelect();

        fireEvent.keyDown(screen.getByRole("option", { selected: true }), { key: "Tab" });

        await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
        expect(onChange).not.toHaveBeenCalled();
    });
});
