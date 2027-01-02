import { BaseEntity, Entity, Enum, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { RatingSource } from "@src/library/entities/library.enums";

export const SETTINGS_ID = "settings";

/** Settings that apply to the whole installation. The table has at most one row. */
@Entity()
export class Settings extends BaseEntity {
    @PrimaryKey({ columnType: "text" })
    id: string = SETTINGS_ID;

    // Must never be part of a response of the API
    @Property({ columnType: "text", nullable: true })
    tmdbAccessToken?: string | null;

    // Must never be part of a response of the API
    @Property({ columnType: "text", nullable: true })
    mdblistApiKey?: string | null;

    @Enum({ items: () => RatingSource, default: RatingSource.imdb })
    mainRatingSource: RatingSource = RatingSource.imdb;

    @Property({ columnType: "boolean", default: true })
    storeImages: boolean = true;

    @Property({ columnType: "text", default: "Europe/Vienna" })
    timeZone: string = "Europe/Vienna";

    @Property({ columnType: "boolean", default: false })
    isJellyfinEnabled: boolean = false;

    @Property({ columnType: "text", nullable: true })
    jellyfinUsername?: string | null;

    // Must never be part of a response of the API
    @Property({ columnType: "text", nullable: true })
    jellyfinPasswordHash?: string | null;
}
