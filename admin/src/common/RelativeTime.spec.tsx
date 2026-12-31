import { render } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { RelativeTime } from "./RelativeTime";

const now = new Date("2026-03-10T12:00:00Z");

beforeEach(() => {
    vi.useFakeTimers({ now });
});

afterEach(() => {
    vi.useRealTimers();
});

it.each([
    { value: "2026-03-10T11:59:30Z", text: "this minute" },
    { value: "2026-03-10T12:00:30Z", text: "this minute" },
    { value: "2026-03-10T11:01:00Z", text: "59 minutes ago" },
    { value: "2026-03-10T11:00:00Z", text: "1 hour ago" },
    { value: "2026-03-09T12:00:00Z", text: "yesterday" },
    { value: "2026-03-01T12:00:00Z", text: "9 days ago" },
])("shows $value as $text", ({ value, text }) => {
    const { container } = render(
        <IntlProvider locale="en">
            <RelativeTime value={value} />
        </IntlProvider>,
    );

    expect(container.textContent).toBe(text);
});
