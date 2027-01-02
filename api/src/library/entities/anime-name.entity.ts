import { BaseEntity, Entity, Enum, Index, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { randomUUID } from "crypto";

import { TitleType } from "./library.enums";

/** Name of an anime from AniDB in any language, with its place in the metadata source. `AnimeListService` replaces all of them. */
@Entity()
@Index({ properties: ["key", "type"] })
export class AnimeName extends BaseEntity {
    @PrimaryKey({ type: "uuid" })
    id: string = randomUUID();

    // Different spellings of the same name have the same key
    @Property({ columnType: "text" })
    key: string;

    @Enum({ items: () => TitleType })
    type: TitleType;

    // Synonyms and short names are less certain
    @Property({ columnType: "boolean" })
    isOfficial: boolean;

    @Property({ columnType: "integer" })
    anidbId: number;

    @Property({ columnType: "text" })
    metadataId: string;

    // AniDB has an entry for each season. Missing if the anime covers several seasons of the metadata source.
    @Property({ columnType: "integer", nullable: true })
    season?: number | null;

    // Added to the number of an episode to get the one in the season of the metadata source
    @Property({ columnType: "integer" })
    episodeOffset: number;
}
