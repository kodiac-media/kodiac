"use client";
import { applyStoredTheme, THEME_STORAGE_KEY } from "@src/util/theme";
import { useLayoutEffect } from "react";

const script = `try{document.documentElement.dataset.theme=localStorage.getItem("${THEME_STORAGE_KEY}")==="light"?"light":"dark"}catch{}`;

/** Applies the theme of the viewer before the page is visible. The server can't do it, because all viewers get the same cached page. */
export const ThemeScript = () => {
    // Changing the language creates a new `<html>` without the attribute, and the browser does not run the script again
    useLayoutEffect(applyStoredTheme, []);

    // React warns about scripts that it creates in the browser, except for types that are not JavaScript
    return (
        <script
            type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: script }}
        />
    );
};
