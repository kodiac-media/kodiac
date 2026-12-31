import { getPreferredLanguage } from "@src/util/getPreferredLanguage";
import { expect, it } from "vitest";

it.each([
    ["de-AT,de;q=0.9,en;q=0.8", "de"],
    ["fr-FR,fr;q=0.9,de;q=0.5,en;q=0.7", "en"],
    ["DE", "de"],
    ["de;q=0, en;q=0.1", "en"],
    ["fr", "en"],
    ["", "en"],
    [null, "en"],
])("picks the language for %s", (acceptLanguage, expected) => {
    expect(getPreferredLanguage(acceptLanguage, ["en", "de"])).toBe(expected);
});
