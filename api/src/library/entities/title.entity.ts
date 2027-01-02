import {
    BaseEntity,
    Collection,
    Entity,
    Enum,
    Index,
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

import { Library } from "./library.entity";
import { Genre, MatchSource, MetadataStatus, NotFoundReason, TitleField, TitleImageType, TitleType } from "./library.enums";
import { MediaFile } from "./media-file.entity";
import { Season } from "./season.entity";
import { TitleRating } from "./title-rating.entity";
import { TitleTranslation } from "./title-translation.entity";

export interface SeasonEpisodeCount {
    season: number;
    episodes: number;
    /** Not 1 if the metadata source numbers the episodes across all seasons */
    firstNumber?: number;
}

/** Another order of the episodes than the one of the seasons in the metadata source */
export interface EpisodeOrder {
    /** `null` if it does not come from the metadata source */
    name: string | null;
    /** The numbers of the files continue across all seasons */
    isContinuous: boolean;
    seasons: { number: number; episodes: { season: number; episode: number }[] }[];
}

@Entity()
@ObjectType()
@Unique({ properties: ["library", "type", "detectedKey"] })
export class Title extends BaseEntity {
    [OptionalProps]?:
        "genres" | "isMatchOutdated" | "lockedFields" | "lockedImages" | "metadataStatus" | "seasonEpisodeCounts" | "createdAt" | "updatedAt";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Library, { ref: true, deleteRule: "cascade" })
    library: Ref<Library>;

    @Enum({ items: () => TitleType })
    @Field(() => TitleType)
    type: TitleType;

    @Property({ columnType: "text" })
    @Field({ description: "Read from the path of the files" })
    detectedName: string;

    @Property({ columnType: "text", nullable: true, lazy: true, generated: `("searchText"("detectedName")) stored` })
    detectedNameSearchText?: string | null;

    @Property({ columnType: "integer", nullable: true })
    @Field(() => Int, { nullable: true, description: "Read from the path of the files" })
    detectedYear?: number | null;

    // Assigns new files to this title. Files with different spellings of the same name get the same key.
    @Property({ columnType: "text" })
    detectedKey: string;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true, description: "Replaces the name when titles are sorted" })
    sortName?: string | null;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true })
    originalName?: string | null;

    @Property({ columnType: "text", nullable: true, lazy: true, generated: `("searchText"("originalName")) stored` })
    originalNameSearchText?: string | null;

    @Property({ columnType: "integer", nullable: true })
    @Field(() => Int, { nullable: true })
    year?: number | null;

    @Enum({ items: () => Genre, array: true })
    @Field(() => [Genre])
    genres: Genre[] = [];

    @Enum({ items: () => TitleField, array: true })
    @Field(() => [TitleField], { description: "Changed manually, therefore not overwritten by the metadata source" })
    lockedFields: TitleField[] = [];

    @Property({ columnType: "integer", nullable: true })
    @Field(() => Int, { nullable: true })
    runtimeMinutes?: number | null;

    @Property({ columnType: "text", nullable: true })
    posterPath?: string | null;

    @Property({ columnType: "text", nullable: true })
    backdropPath?: string | null;

    @Enum({ items: () => TitleImageType, array: true })
    @Field(() => [TitleImageType], { description: "Chosen manually, therefore not overwritten by the metadata source" })
    lockedImages: TitleImageType[] = [];

    // Episodes per season in the metadata source, including specials
    @Property({ type: "json", columnType: "jsonb" })
    seasonEpisodeCounts: SeasonEpisodeCount[] = [];

    /** Only set if the numbers of the files don't follow the seasons of the metadata source */
    @Property({ type: "jsonb", nullable: true })
    episodeOrder?: EpisodeOrder | null;

    @Enum({ items: () => MetadataStatus })
    @Field(() => MetadataStatus)
    metadataStatus: MetadataStatus = MetadataStatus.pending;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true, description: "ID in the metadata source" })
    metadataId?: string | null;

    @Enum({ items: () => MatchSource, nullable: true })
    @Field(() => MatchSource, { nullable: true, description: "Missing without an entry in the metadata source" })
    matchSource?: MatchSource | null;

    @Enum({ items: () => NotFoundReason, nullable: true })
    @Field(() => NotFoundReason, { nullable: true, description: "Only for titles that were not found. Missing if the last search was long ago." })
    notFoundReason?: NotFoundReason | null;

    // The next refresh searches for the entry in the metadata source again
    @Property({ columnType: "boolean" })
    isMatchOutdated: boolean = false;

    @Property({ columnType: "timestamp with time zone", nullable: true })
    @Field(() => Date, { nullable: true, description: "Last search or load in the metadata source" })
    metadataLoadedAt?: Date | null;

    // Assigns the ratings of other providers
    @Property({ columnType: "text", nullable: true })
    @Index()
    imdbId?: string | null;

    // Last successful request to the ratings provider, also if it does not know the title
    @Property({ columnType: "timestamp with time zone", nullable: true })
    ratingsLoadedAt?: Date | null;

    @OneToMany(() => TitleRating, (rating) => rating.title)
    ratings = new Collection<TitleRating>(this);

    @OneToMany(() => TitleTranslation, (translation) => translation.title)
    translations = new Collection<TitleTranslation>(this);

    @OneToMany(() => Season, (season) => season.title, { orderBy: { number: "asc" } })
    seasons = new Collection<Season>(this);

    @OneToMany(() => MediaFile, (file) => file.title, { orderBy: { path: "asc" } })
    files = new Collection<MediaFile>(this);

    @Property({ columnType: "timestamp with time zone" })
    @Field()
    createdAt: Date = new Date();

    @Property({ columnType: "timestamp with time zone", onUpdate: () => new Date() })
    @Field()
    updatedAt: Date = new Date();

    getImagePath(type: TitleImageType): string | null | undefined {
        return type === TitleImageType.poster ? this.posterPath : this.backdropPath;
    }

    /** Scans keep the image. */
    chooseImage(type: TitleImageType, path: string): void {
        this.resetImage(type, path);
        this.lockedImages = [...this.lockedImages, type];
    }

    /** Scans can replace the image. */
    resetImage(type: TitleImageType, path: string | null): void {
        if (type === TitleImageType.poster) {
            this.posterPath = path;
        } else {
            this.backdropPath = path;
        }
        this.lockedImages = this.lockedImages.filter((lockedImage) => lockedImage !== type);
    }
}
