"use client";
import { useSyncExternalStore } from "react";

type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "kodiac-theme";

// `data-theme` of `<html>` is the only state, so that the CSS applies before React has loaded
function getTheme(): Theme {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function subscribe(onChange: () => void) {
    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
}

/** On the server always `dark`, because it does not know the choice of the viewer. */
export const useTheme = () => useSyncExternalStore<Theme>(subscribe, getTheme, () => "dark");

export function setTheme(theme: Theme) {
    document.documentElement.dataset.theme = theme;
    try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
        // Without storage, the choice only lasts until the next page load
    }
}

export function applyStoredTheme() {
    try {
        document.documentElement.dataset.theme = localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
    } catch {
        // Keeps the dark theme
    }
}
