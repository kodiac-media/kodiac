import { createRoot } from "react-dom/client";

import { App } from "./App";

const loadHtml = () => {
    const rootElement = document.querySelector<HTMLElement>("#root");
    if (!rootElement) {
        return false;
    }

    // Without `StrictMode`, because `StackPageTitle` does not update the breadcrumb in it
    const root = createRoot(rootElement);
    root.render(<App />);
};

if (["interactive", "complete"].includes(document.readyState)) {
    loadHtml();
} else {
    document.addEventListener("DOMContentLoaded", loadHtml, false);
}
