import {
    BaseEntity,
    BigIntType,
    Collection,
    Entity,
    Enum,
    Index,
    ManyToMany,
    ManyToOne,
    OptionalProps,
    PrimaryKey,
    Property,
    Ref,
    Unique,
} from "@mikro-orm/postgresql";
import { Field, Float, ID, ObjectType } from "@nestjs/graphql";
import type { components } from "@src/media/media-service.generated";
import { randomUUID } from "crypto";

import type { TrackSettings } from "../media-file-tracks";
import { Episode } from "./episode.entity";
import { Library } from "./library.entity";
import { FileProblemReason, MediaFileProblem } from "./library.enums";
import { AudioStream, SubtitleStream, VideoStream } from "./media-streams.object";
import { Title } from "./title.entity";

type Schemas = components["schemas"];

@Entity()
@ObjectType()
@Unique({ properties: ["library", "path"] })
export class MediaFile extends BaseEntity {
    [OptionalProps]?:
        "detectedEpisodes" | "videoStreams" | "audioStreams" | "subtitleStreams" | "trackSettings" | "isAssignedManually" | "createdAt" | "edition";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Library, { ref: true, deleteRule: "cascade" })
    library: Ref<Library>;

    @Property({ columnType: "text" })
    @Field({ description: "Relative to the media root" })
    path: string;

    @Property({ type: new BigIntType("number") })
    @Field(() => Float, { description: "In bytes" })
    size: number;

    @Property({ type: new BigIntType("number") })
    modifiedAtMs: number;

    @Enum({ items: () => MediaFileProblem, nullable: true })
    @Field(() => MediaFileProblem, { nullable: true })
    problem?: MediaFileProblem | null;

    /** Not ignored anymore if the file changes or does not fit for another reason. */
    @Enum({ items: () => FileProblemReason, nullable: true })
    ignoredFileProblem?: FileProblemReason | null;

    @Index()
    @ManyToOne(() => Title, { ref: true, nullable: true, deleteRule: "set null" })
    title?: Ref<Title> | null;

    @Property({ columnType: "integer", nullable: true })
    detectedSeason?: number | null;

    @Property({ type: "json", columnType: "jsonb" })
    detectedEpisodes: number[] = [];

    // Name in the list of anime. Converts the detected season and episodes, because AniDB has an own entry for each season.
    @Property({ columnType: "text", nullable: true })
    animeKey?: string | null;

    @Property()
    @Field({ description: "Scans keep the title and the episodes" })
    isAssignedManually: boolean = false;

    @ManyToMany(() => Episode, (episode) => episode.files, { owner: true })
    episodes = new Collection<Episode>(this);

    @Property({ columnType: "text", nullable: true })
    detectedEdition?: string | null;

    /** Replaces the edition from the path. An empty text stands for the normal edition. */
    @Property({ columnType: "text", nullable: true })
    manualEdition?: string | null;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true })
    container?: string | null;

    @Property({ columnType: "integer", nullable: true })
    @Field(() => Float, { nullable: true })
    durationMs?: number | null;

    @Property({ type: new BigIntType("number"), nullable: true })
    @Field(() => Float, { nullable: true, description: "In bits per second" })
    bitRate?: number | null;

    @Property({ type: "json", columnType: "jsonb" })
    @Field(() => [VideoStream])
    videoStreams: Schemas["VideoStream"][] = [];

    @Property({ type: "json", columnType: "jsonb" })
    @Field(() => [AudioStream])
    audioStreams: Schemas["AudioStream"][] = [];

    @Property({ type: "json", columnType: "jsonb" })
    @Field(() => [SubtitleStream])
    subtitleStreams: Schemas["SubtitleStream"][] = [];

    @Property({ type: "json", columnType: "jsonb" })
    trackSettings: TrackSettings = {};

    @Property({ columnType: "timestamp with time zone" })
    @Field()
    createdAt: Date = new Date();

    @Property({ persist: false })
    @Field(() => String, { nullable: true, description: "Cut of a movie, such as `Extended Edition`. Missing for the normal one and for episodes." })
    get edition(): string | null {
        return this.detectedEpisodes.length > 0 ? null : (this.manualEdition ?? this.detectedEdition) || null;
    }
}
