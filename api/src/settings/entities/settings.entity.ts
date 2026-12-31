import { BaseEntity, Entity, PrimaryKey, Property } from "@mikro-orm/postgresql";

export const SETTINGS_ID = "settings";

/** Settings that apply to the whole installation. The table has at most one row. */
@Entity()
export class Settings extends BaseEntity {
    @PrimaryKey({ columnType: "text" })
    id: string = SETTINGS_ID;

    // Must never be part of a response of the API
    @Property({ columnType: "text", nullable: true })
    tmdbAccessToken?: string | null;

    @Property({ columnType: "boolean", default: true })
    storeImages: boolean = true;

    @Property({ columnType: "text", default: "Europe/Vienna" })
    timeZone: string = "Europe/Vienna";
}
