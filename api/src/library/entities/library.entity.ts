import { BaseEntity, Collection, Entity, Enum, Index, ManyToOne, OneToMany, OptionalProps, PrimaryKey, Property, Ref } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";
import { TaskRun } from "@src/tasks/entities/task-run.entity";
import { randomUUID } from "crypto";

import { LibraryScanError, LibraryScanStatus, LibraryType } from "./library.enums";
import { MediaFile } from "./media-file.entity";
import { Title } from "./title.entity";

@Entity()
@ObjectType()
export class Library extends BaseEntity {
    [OptionalProps]?: "scanStatus" | "createdAt" | "updatedAt";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @Property({ columnType: "text" })
    @Field()
    name: string;

    @Enum({ items: () => LibraryType })
    @Field(() => LibraryType)
    type: LibraryType;

    // Type that the files were last assigned with. If it differs from `type`, the next scan assigns all files again.
    @Enum({ items: () => LibraryType, nullable: true })
    scannedType?: LibraryType | null;

    // Version of the list of anime that the files were last assigned with. If there is another one, the next scan assigns all files again.
    @Property({ columnType: "timestamp with time zone", nullable: true })
    scannedAnimeListAt?: Date | null;

    @Property({ type: "array", columnType: "text[]" })
    @Field(() => [String], { description: "Relative to the media root" })
    folders: string[];

    @Enum({ items: () => LibraryScanStatus })
    @Field(() => LibraryScanStatus)
    scanStatus: LibraryScanStatus = LibraryScanStatus.idle;

    @Enum({ items: () => LibraryScanError, nullable: true })
    @Field(() => LibraryScanError, { nullable: true })
    scanError?: LibraryScanError | null;

    @Property({ columnType: "timestamp with time zone", nullable: true })
    @Field(() => Date, { nullable: true, description: "End of the last successful scan" })
    scannedAt?: Date | null;

    @Index()
    @ManyToOne(() => TaskRun, { ref: true, nullable: true, deleteRule: "set null" })
    scanRun?: Ref<TaskRun> | null;

    // The card of the library shows the backdrop of this title. Without it, the last added title is used.
    @Index()
    @ManyToOne(() => Title, { ref: true, nullable: true, deleteRule: "set null" })
    bannerTitle?: Ref<Title> | null;

    @OneToMany(() => Title, (title) => title.library)
    titles = new Collection<Title>(this);

    @OneToMany(() => MediaFile, (file) => file.library)
    files = new Collection<MediaFile>(this);

    @Property({ columnType: "timestamp with time zone" })
    @Field()
    createdAt: Date = new Date();

    // Not updated by scans, because the form uses it to detect conflicts
    @Property({ columnType: "timestamp with time zone" })
    @Field()
    updatedAt: Date = new Date();
}

/** If this is `false`, a scan with one of the two gives other titles than a scan with the other one. */
export function hasSameFiles(library: Pick<Library, "type" | "folders">, otherLibrary: Pick<Library, "type" | "folders">): boolean {
    return library.type === otherLibrary.type && [...library.folders].sort().join("\n") === [...otherLibrary.folders].sort().join("\n");
}
