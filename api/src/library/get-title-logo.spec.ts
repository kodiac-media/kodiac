import { describe, expect, it } from "vitest";

import { Language, TranslatedField } from "./entities/library.enums";
import { getTitleLogo } from "./get-title-logo";

const { de, en } = Language;

describe("getTitleLogo", () => {
    const create = (language: Language, overrides: Partial<Parameters<typeof getTitleLogo>[0][number]> = {}) => ({
        language,
        name: "Ringfall",
        logoPath: `/${language}.png`,
        logoAspectRatio: 2,
        isLogoLocked: false,
        lockedFields: [],
        ...overrides,
    });
    const getPath = (translations: Parameters<typeof getTitleLogo>[0], language: Language) => getTitleLogo(translations, language)?.path;

    it("uses the logo of the language", () => {
        expect(getTitleLogo([create(de), create(en)], de)).toEqual({ language: de, path: "/de.png", aspectRatio: 2, isChosen: false });
    });

    it("uses a chosen logo in all languages with the same name", () => {
        expect(getTitleLogo([create(de), create(en, { isLogoLocked: true })], de)).toMatchObject({ language: en, path: "/en.png", isChosen: false });
        expect(getPath([create(de, { name: null }), create(en, { isLogoLocked: true })], de)).toBe("/en.png");
        expect(getPath([create(en, { isLogoLocked: true })], de)).toBe("/en.png");
    });

    it("uses a chosen logo if the name is only spelled differently", () => {
        const german = create(de, { name: "Ringfall – Der Anfang" });
        expect(getPath([german, create(en, { name: "Ringfall: Der Anfang", isLogoLocked: true })], de)).toBe("/en.png");
    });

    it("uses no chosen logo with another name", () => {
        expect(getPath([create(de, { name: "Ringsturz" }), create(en, { isLogoLocked: true })], de)).toBe("/de.png");
    });

    it("prefers the logo that was chosen for the language", () => {
        expect(getTitleLogo([create(de, { isLogoLocked: true }), create(en, { isLogoLocked: true })], de)).toMatchObject({
            path: "/de.png",
            isChosen: true,
        });
    });

    it("shows a changed name only as a chosen logo", () => {
        const lockedFields = [TranslatedField.name];
        expect(getPath([create(de, { lockedFields })], de)).toBeUndefined();
        expect(getPath([create(de, { lockedFields, isLogoLocked: true })], de)).toBe("/de.png");
    });

    it("has no logo without an image", () => {
        expect(getTitleLogo([create(de, { logoPath: null })], de)).toBeNull();
        expect(getTitleLogo([], de)).toBeNull();
    });
});
