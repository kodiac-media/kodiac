import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { BlockContext } from "@dextinity/cms-admin";
import de from "@src/../lang/project/de.json";
import en from "@src/../lang/project/en.json";
import type { SpaceBlockData } from "@src/blocks.generated";
import { render } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { expect, it } from "vitest";

import { SpaceBlock } from "./SpaceBlock";

const theme = readFileSync(join(import.meta.dirname, "../../../../site/src/styles/theme.scss"), "utf8");

// A dynamic spacing occurs once per breakpoint
const sizes = new Map<string, number[]>();
for (const [, name, size] of theme.matchAll(/--spacing-([ds]\d+):\s*(\d+)px;/g)) {
    sizes.set(name, [...(sizes.get(name) ?? []), Number(size)]);
}

const spacings = [...sizes].map(([name, values]) => {
    const isDynamic = name.startsWith("d");
    return {
        name: name as SpaceBlockData["spacing"],
        label: `${isDynamic ? "Dynamic" : "Static"} ${name.slice(1)}`,
        germanLabel: `${isDynamic ? "Dynamisch" : "Statisch"} ${name.slice(1)}`,
        size: isDynamic ? `${Math.min(...values)}–${Math.max(...values)} px` : `${values.join(", ")} px`,
    };
});

function renderLabel(spacing: SpaceBlockData["spacing"], locale: string, messages?: Record<string, string>) {
    // The space block does not read the context
    const [preview] = SpaceBlock.previewContent({ ...SpaceBlock.defaultValues(), spacing }, {} as BlockContext);
    const { container } = render(
        <IntlProvider locale={locale} messages={messages} onError={() => {}}>
            {preview?.type === "text" && preview.content}
        </IntlProvider>,
    );
    return container.textContent;
}

it("finds the spacings in the theme of the site", () => {
    expect([...sizes.keys()].sort()).toEqual(["d100", "d200", "d300", "d400", "s100", "s200", "s300", "s400", "s500", "s600"]);
});

it.each(spacings)("shows the size of $name from the theme of the site", ({ name, label, germanLabel, size }) => {
    expect(renderLabel(name, "en")).toBe(`${label} (${size})`);
    expect(renderLabel(name, "en", en)).toBe(`${label} (${size})`);
    expect(renderLabel(name, "de", de)).toBe(`${germanLabel} (${size})`);
});
