import type { EntityManager } from "@mikro-orm/postgresql";
import { beforeEach, describe, expect, it } from "vitest";

import { Genre, TitleField } from "./entities/library.enums";
import type { Title } from "./entities/title.entity";
import { TitleService } from "./title.service";

describe("TitleService", () => {
    const service = new TitleService({} as EntityManager);
    const unchanged = { translations: [], genres: [Genre.drama, Genre.comedy], year: 2010 };
    let title: Title;

    beforeEach(() => {
        title = { genres: [Genre.comedy, Genre.drama], year: 2010, detectedYear: 2011, lockedFields: [] as TitleField[] } as Title;
    });

    it("locks only changed fields", () => {
        expect(service.update(title, unchanged)).toBe(false);
        expect(title.lockedFields).toEqual([]);

        expect(service.update(title, { ...unchanged, genres: [Genre.war] })).toBe(false);
        expect(title).toMatchObject({ genres: [Genre.war], year: 2010, lockedFields: [TitleField.genres] });
    });

    it("unlocks cleared fields", () => {
        service.update(title, { ...unchanged, genres: [Genre.war], year: 1999 });

        expect(service.update(title, { ...unchanged, genres: [], year: null })).toBe(true);
        expect(title).toMatchObject({ genres: [], year: 2011, lockedFields: [] });
    });

    it("keeps fields that are empty but not locked", () => {
        expect(service.update(title, { ...unchanged, genres: [], year: null })).toBe(false);
        expect(title).toMatchObject({ genres: [Genre.comedy, Genre.drama], year: 2010 });
    });

    it("removes an empty sort name", () => {
        service.update(title, { ...unchanged, sortName: " Matrix 1 " });
        expect(title.sortName).toBe("Matrix 1");

        service.update(title, { ...unchanged, sortName: " " });
        expect(title.sortName).toBeNull();
    });
});
