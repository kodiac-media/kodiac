import { describe, expect, it } from "vitest";

import { Language, TranslatedField } from "./entities/library.enums";
import { applyTranslation, updateTranslations } from "./update-translations";

describe("updateTranslations", () => {
    it("keeps changed texts until they are cleared", () => {
        const translation = { name: "Pilot", overview: "Text", lockedFields: [] as TranslatedField[] };
        const update = (change: { name: string | null; overview: string | null }) =>
            updateTranslations(() => translation, [{ language: Language.en, ...change }]);

        expect(update({ name: "Pilot", overview: "Own text" })).toBe(false);
        expect(translation.lockedFields).toEqual([TranslatedField.overview]);

        applyTranslation(translation, { name: "New name", overview: "New text" });
        expect(translation).toMatchObject({ name: "New name", overview: "Own text" });

        expect(update({ name: "New name", overview: " " })).toBe(true);
        expect(translation).toEqual({ name: "New name", overview: null, lockedFields: [] });
    });
});
