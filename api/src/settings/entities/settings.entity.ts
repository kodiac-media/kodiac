import { BaseEntity, Entity, Enum, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { RatingSource } from "@src/library/entities/library.enums";

import { TranscodingQuality } from "./settings.enums";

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

    @Property({ columnType: "boolean", default: true })
    isAnimeListUsed: boolean = true;

    // Last request to AniDB, also if it failed, because only one per day is allowed
    @Property({ columnType: "timestamp with time zone", nullable: true })
    animeListRequestedAt?: Date | null;

    // Last successful update
    @Property({ columnType: "timestamp with time zone", nullable: true })
    animeListLoadedAt?: Date | null;

    @Property({ columnType: "text", default: "Europe/Vienna" })
    timeZone: string = "Europe/Vienna";

    @Property({ columnType: "boolean", default: true })
    isVideoTranscodingAllowed: boolean = true;

    @Property({ columnType: "boolean", default: true })
    isAudioTranscodingAllowed: boolean = true;

    // "cpu" or the ID of a GPU. Without it, the media service uses a GPU if there is one.
    @Property({ columnType: "text", nullable: true })
    transcodingDevice?: string | null;

    @Enum({ items: () => TranscodingQuality, default: TranscodingQuality.balanced })
    transcodingQuality: TranscodingQuality = TranscodingQuality.balanced;

    @Property({ columnType: "integer", default: 1080 })
    maxTranscodingHeight: number = 1080;

    // Without it, only the number of all ffmpeg processes is limited
    @Property({ columnType: "integer", nullable: true, default: 3 })
    maxVideoTranscodings?: number | null = 3;
}
