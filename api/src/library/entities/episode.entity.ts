import {
    BaseEntity,
    Collection,
    Entity,
    ManyToMany,
    ManyToOne,
    OneToMany,
    OptionalProps,
    PrimaryKey,
    Property,
    Ref,
    Unique,
} from "@mikro-orm/postgresql";
import { Field, ID, Int, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { EpisodeTranslation } from "./episode-translation.entity";
import { MediaFile } from "./media-file.entity";
import { Season } from "./season.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["season", "number"] })
export class Episode extends BaseEntity {
    [OptionalProps]?: "isInMetadataSource" | "isStillLocked" | "updatedAt";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Season, { ref: true, deleteRule: "cascade" })
    season: Ref<Season>;

    @Property({ columnType: "integer" })
    @Field(() => Int)
    number: number;

    // Without a file, only these episodes are kept
    @Property({ columnType: "boolean" })
    isInMetadataSource: boolean = false;

    // Place in the metadata source, which differs if its season was split
    @Property({ columnType: "integer", nullable: true })
    metadataSeason?: number | null;

    @Property({ columnType: "integer", nullable: true })
    metadataNumber?: number | null;

    @Property({ columnType: "date", type: "date", nullable: true })
    @Field(() => String, { nullable: true, description: "Date in the format `YYYY-MM-DD`" })
    airDate?: string | null;

    @Property({ columnType: "integer", nullable: true })
    runtimeMinutes?: number | null;

    @Property({ columnType: "text", nullable: true })
    stillPath?: string | null;

    @Property({ columnType: "boolean" })
    @Field({ description: "Chosen manually, therefore not overwritten by the metadata source" })
    isStillLocked: boolean = false;

    @OneToMany(() => EpisodeTranslation, (translation) => translation.episode)
    translations = new Collection<EpisodeTranslation>(this);

    @ManyToMany(() => MediaFile, (file) => file.episodes, { orderBy: { path: "asc" } })
    files = new Collection<MediaFile>(this);

    @Property({ columnType: "timestamp with time zone", onUpdate: () => new Date() })
    @Field()
    updatedAt: Date = new Date();

    /** Scans keep the image. */
    chooseStill(path: string): void {
        this.stillPath = path;
        this.isStillLocked = true;
    }
}
