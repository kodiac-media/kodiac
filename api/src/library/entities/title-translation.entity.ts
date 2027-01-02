import { BaseEntity, Entity, Enum, ManyToOne, OptionalProps, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { Language, TranslatedField } from "./library.enums";
import { Title } from "./title.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["title", "language"] })
export class TitleTranslation extends BaseEntity {
    [OptionalProps]?: "isLogoLocked" | "isThumbnailLocked" | "lockedFields";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Title, { ref: true, deleteRule: "cascade" })
    title: Ref<Title>;

    @Enum({ items: () => Language })
    @Field(() => Language)
    language: Language;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true })
    name?: string | null;

    // Stored, because the search would be slow if it had to calculate it for all titles
    @Property({ columnType: "text", nullable: true, lazy: true, generated: `("searchText"("name")) stored` })
    nameSearchText?: string | null;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true })
    overview?: string | null;

    // Image with the name of the title in this language
    @Property({ columnType: "text", nullable: true })
    logoPath?: string | null;

    // Width divided by height
    @Property({ columnType: "double precision", nullable: true })
    logoAspectRatio?: number | null;

    // Chosen manually, therefore not overwritten by the metadata source
    @Property()
    isLogoLocked: boolean = false;

    // Landscape image that contains the name of the title in this language
    @Property({ columnType: "text", nullable: true })
    thumbnailPath?: string | null;

    // Chosen manually, therefore not overwritten by the metadata source
    @Property()
    isThumbnailLocked: boolean = false;

    @Enum({ items: () => TranslatedField, array: true })
    @Field(() => [TranslatedField], { description: "Changed manually, therefore not overwritten by the metadata source" })
    lockedFields: TranslatedField[] = [];

    /** Scans keep the logo. */
    chooseLogo(logo: { path: string; aspectRatio: number }): void {
        this.resetLogo(logo);
        this.isLogoLocked = true;
    }

    /** Scans can replace the logo. */
    resetLogo(logo: { path: string; aspectRatio: number } | null): void {
        this.logoPath = logo?.path ?? null;
        this.logoAspectRatio = logo?.aspectRatio ?? null;
        this.isLogoLocked = false;
    }

    /** Scans keep the thumbnail. */
    chooseThumbnail(path: string): void {
        this.thumbnailPath = path;
        this.isThumbnailLocked = true;
    }

    /** Scans can replace the thumbnail. */
    resetThumbnail(path: string | null): void {
        this.thumbnailPath = path;
        this.isThumbnailLocked = false;
    }
}
