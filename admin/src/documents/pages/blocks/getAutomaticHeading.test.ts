import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { TitleRowBlockData } from "@src/blocks.generated";
import { getLanguageConfig, supportedLanguages } from "@src/lang";
import { createIntl } from "react-intl";
import { describe, expect, it } from "vitest";

import { getAutomaticHeading } from "./getAutomaticHeading";

const readTexts = (path: string): Record<string, string> => JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8"));

describe("getAutomaticHeading", () => {
    const intl = createIntl({ locale: "de", messages: getLanguageConfig("de").messages });
    const getHeading = (selection: Partial<TitleRowBlockData["selection"]>, values: Partial<TitleRowBlockData> = {}) =>
        getAutomaticHeading(intl, {
            content: "titles",
            showRanks: false,
            ...values,
            selection: { source: "newest", titleIds: [], count: 10, ...selection },
        });

    it("fits the selection", () => {
        expect(getHeading({})).toBe("Kürzlich hinzugefügt");
        expect(getHeading({ kind: "movies" })).toBe("Kürzlich hinzugefügt: Filme");
        expect(getHeading({ source: "bestRated", genre: "scienceFiction" }, { showRanks: true })).toBe("Top 10: Science-Fiction");
        expect(getHeading({ source: "random", kind: "series" })).toBe("Serien");
        expect(getHeading({ source: "manual", kind: "series" })).toBe("Entdecken");
    });

    it("ignores the selection if the row shows something else", () => {
        expect(getHeading({ kind: "movies" }, { content: "continueWatching" })).toBe("Weiterschauen");
    });

    it.each(supportedLanguages)("has the same texts as the site (%s)", (language) => {
        const siteTexts = readTexts(`../site/lang/${language}.json`);
        const prefix = "titleRowBlock.automaticHeading.";
        const texts = Object.entries(readTexts(`lang/project/${language}.json`)).filter(([id]) => id.startsWith(prefix));
        expect(texts).not.toHaveLength(0);
        for (const [id, text] of texts) {
            expect(text).toBe(siteTexts[`titleRow.${id.slice(prefix.length)}`]);
        }
    });
});
