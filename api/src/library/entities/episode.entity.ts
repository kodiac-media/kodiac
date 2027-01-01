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
import { EpisodeImageType } from "./library.enums";
import { MediaFile } from "./media-file.entity";
import { Season } from "./season.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["season", "number"] })
export class Episode extends BaseEntity {
    [OptionalProps]?: "isStillLocked" | "updatedAt";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Season, { ref: true, deleteRule: "cascade" })
    season: Ref<Season>;

    @Property({ columnType: "integer" })
    @Field(() => Int)
    number: number;

    @Property({ columnType: "date", type: "date", nullable: true })
    @Field(() => String, { nullable: true, description: "Date in the format `YYYY-MM-DD`" })
    airDate?: string | null;

    @Property({ columnType: "integer", nullable: true })
    @Field(() => Int, { nullable: true })
    runtimeMinutes?: number | null;

    /** Only set if it was chosen manually. Otherwise the episode has the poster of the season. */
    @Property({ columnType: "text", nullable: true })
    posterPath?: string | null;

    @Property({ columnType: "text", nullable: true })
    stillPath?: string | null;

    @Property({ columnType: "boolean" })
    isStillLocked: boolean = false;

    @OneToMany(() => EpisodeTranslation, (translation) => translation.episode)
    translations = new Collection<EpisodeTranslation>(this);

    @ManyToMany(() => MediaFile, (file) => file.episodes, { orderBy: { path: "asc" } })
    files = new Collection<MediaFile>(this);

    @Property({ columnType: "timestamp with time zone", onUpdate: () => new Date() })
    @Field()
    updatedAt: Date = new Date();

    getLockedImages(): EpisodeImageType[] {
        return [...(this.posterPath ? [EpisodeImageType.poster] : []), ...(this.isStillLocked ? [EpisodeImageType.still] : [])];
    }

    /** Falls back to the poster of the season and the series. */
    async loadImagePath(type: EpisodeImageType): Promise<string | null | undefined> {
        if (type === EpisodeImageType.still) {
            return this.stillPath;
        }
        if (this.posterPath) {
            return this.posterPath;
        }
        const season = await this.season.loadOrFail({ populate: ["title"] });
        return season.posterPath || season.title.$.posterPath;
    }

    /** Scans keep the image. */
    chooseImage(type: EpisodeImageType, path: string): void {
        if (type === EpisodeImageType.poster) {
            this.posterPath = path;
        } else {
            this.stillPath = path;
            this.isStillLocked = true;
        }
    }
}
