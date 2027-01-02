import { BaseEntity, Check, Entity, Index, ManyToOne, OptionalProps, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, Float, ID, ObjectType } from "@nestjs/graphql";
import { Episode } from "@src/library/entities/episode.entity";
import { Title } from "@src/library/entities/title.entity";
import { randomUUID } from "crypto";

import { getResumePosition } from "../playback-progress";

/** Belongs to the edition of a movie or to the episode and not to its file, so that it survives when the file is moved or replaced. */
@Entity()
@ObjectType()
@Unique({ properties: ["viewerId", "title", "edition"] })
@Unique({ properties: ["viewerId", "episode"] })
@Check({ name: "playback_state_item_check", expression: `num_nonnulls("title", "episode") = 1` })
export class PlaybackState extends BaseEntity {
    [OptionalProps]?: "edition" | "isDismissed" | "itemId" | "resumePositionMs";

    @PrimaryKey({ type: "uuid" })
    id: string = randomUUID();

    @Property({ columnType: "text" })
    viewerId: string;

    @Index()
    @ManyToOne(() => Title, { ref: true, nullable: true, deleteRule: "cascade" })
    title?: Ref<Title> | null;

    @Index()
    @ManyToOne(() => Episode, { ref: true, nullable: true, deleteRule: "cascade" })
    episode?: Ref<Episode> | null;

    @Property({ columnType: "text", default: "" })
    @Field({ description: "Edition of the movie. Empty for the normal edition and for episodes." })
    edition: string = "";

    @Property({ columnType: "integer" })
    @Field(() => Float)
    positionMs: number;

    @Property({ columnType: "integer" })
    @Field(() => Float)
    durationMs: number;

    @Property()
    @Field({ description: "Stays true when the viewer starts again or watches another edition" })
    isWatched: boolean;

    /** The viewer does not want to continue the title. Watching it again resets this. */
    @Property()
    isDismissed: boolean = false;

    @Property({ columnType: "timestamp with time zone" })
    @Field()
    lastWatchedAt: Date;

    @Property({ persist: false })
    @Field(() => ID, { description: "ID of the movie or episode" })
    get itemId(): string {
        // The check constraint makes sure that one of them is set
        return (this.title ?? this.episode)?.id as string;
    }

    @Property({ persist: false })
    @Field(() => Float, { description: "Position at which playback continues. 0 if the end was reached." })
    get resumePositionMs(): number {
        return getResumePosition(this);
    }
}
