import { describe, expect, it } from "vitest";

import { Language, TranslatedField } from "./entities/library.enums";
import { getTitleThumbnail } from "./get-title-thumbnail";

const { de, en } = Language;

describe("getTitleThumbnail", () => {
    const create = (language: Language, overrides: Partial<Parameters<typeof getTitleThumbnail>[0][number]> = {}) => ({
        language,
        name: "Ringfall",
        thumbnailPath: `/${language}.jpg`,
        isThumbnailLocked: false,
        lockedFields: [],
        ...overrides,
    });

    it("uses the thumbnail of the language", () => {
        expect(getTitleThumbnail([create(de), create(en)], de)).toEqual({ language: de, path: "/de.jpg", isChosen: false });
    });

    it("uses a chosen thumbnail in another language only with the same name", () => {
        const chosen = create(en, { isThumbnailLocked: true });
        expect(getTitleThumbnail([create(de), chosen], de)).toEqual({ language: en, path: "/en.jpg", isChosen: false });
        expect(getTitleThumbnail([create(de, { name: "Ringsturz" }), chosen], de)).toMatchObject({ path: "/de.jpg" });
    });

    it("shows a changed name only as a chosen thumbnail", () => {
        const lockedFields = [TranslatedField.name];
        expect(getTitleThumbnail([create(de, { lockedFields })], de)).toBeNull();
        expect(getTitleThumbnail([create(de, { lockedFields, isThumbnailLocked: true })], de)).toMatchObject({ path: "/de.jpg", isChosen: true });
    });

    it("has no thumbnail without an image", () => {
        expect(getTitleThumbnail([create(de, { thumbnailPath: null })], de)).toBeNull();
        expect(getTitleThumbnail([], de)).toBeNull();
    });
});
