import { BaseEntity, Collection, Entity, Enum, OneToMany, OptionalProps, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";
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

    @Property({ columnType: "text", unique: true })
    @Field({ description: "Relative to the media root" })
    folder: string;

    @Enum({ items: () => LibraryScanStatus })
    @Field(() => LibraryScanStatus)
    scanStatus: LibraryScanStatus = LibraryScanStatus.idle;

    @Enum({ items: () => LibraryScanError, nullable: true })
    @Field(() => LibraryScanError, { nullable: true })
    scanError?: LibraryScanError | null;

    @Property({ columnType: "timestamp with time zone", nullable: true })
    @Field(() => Date, { nullable: true, description: "End of the last successful scan" })
    scannedAt?: Date | null;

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
