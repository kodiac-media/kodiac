import { EntityManager, type FilterQuery, raw } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { isDeepStrictEqual as isEqual } from "util";

import { type Genre, TitleField } from "./entities/library.enums";
import type { Title } from "./entities/title.entity";
import { lock, unlock } from "./locked-fields";
import { getOrCreateTranslation } from "./metadata/title-metadata.service";
import { type TranslationChange, updateTranslations } from "./update-translations";

interface TitleChange {
    translations: TranslationChange[];
    genres: Genre[];
    year?: number | null;
    sortName?: string | null;
}

@Injectable()
export class TitleService {
    constructor(private readonly entityManager: EntityManager) {}

    /** Finds titles that contain every word in any language. Ignores accents, punctuation and upper and lower case. */
    getSearchQuery(search: string): FilterQuery<Title> {
        const words = search.split(/\s+/).filter(Boolean);
        return {
            $and: words.map((word) => {
                // Without spaces, so that "spiderman" also finds "Spider Man"
                const contains = (column: string) => ({
                    [raw((alias) => `replace(${alias}."${column}", ' ', '') like '%' || "searchText"(?) || '%'`, [word])]: [],
                });
                return {
                    $or: [
                        contains("detectedNameSearchText"),
                        contains("originalNameSearchText"),
                        { translations: { $some: contains("nameSearchText") } },
                    ],
                };
            }),
        };
    }

    /**
     * Changed fields are locked, so that the metadata source does not overwrite them. Clearing a field unlocks it.
     * Returns whether a field was unlocked and has to be loaded from the metadata source.
     */
    update(title: Title, { translations, genres, year, sortName }: TitleChange): boolean {
        // Changed translations alone would not update it
        title.updatedAt = new Date();
        title.sortName = sortName?.trim() || null;
        const unlocked = [
            this.updateGenres(title, genres),
            this.updateYear(title, year ?? null),
            updateTranslations((language) => getOrCreateTranslation(this.entityManager, title, language), translations),
        ];
        return unlocked.includes(true);
    }

    private updateGenres(title: Title, genres: Genre[]): boolean {
        if (genres.length > 0) {
            if (!isEqual(genres.toSorted(), title.genres.toSorted())) {
                title.genres = genres;
                title.lockedFields = lock(title.lockedFields, TitleField.genres);
            }
            return false;
        }
        if (!title.lockedFields.includes(TitleField.genres)) {
            return false;
        }
        title.genres = [];
        title.lockedFields = unlock(title.lockedFields, TitleField.genres);
        return true;
    }

    private updateYear(title: Title, year: number | null): boolean {
        if (year !== null) {
            if (year !== title.year) {
                title.year = year;
                title.lockedFields = lock(title.lockedFields, TitleField.year);
            }
            return false;
        }
        if (!title.lockedFields.includes(TitleField.year)) {
            return false;
        }
        title.year = title.detectedYear;
        title.lockedFields = unlock(title.lockedFields, TitleField.year);
        return true;
    }
}
