import { BaseEntity, Entity, Enum, ManyToOne, OptionalProps, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { Language, TranslatedField } from "./library.enums";
import { Title } from "./title.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["title", "language"] })
export class TitleTranslation extends BaseEntity {
    [OptionalProps]?: "lockedFields";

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

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true })
    overview?: string | null;

    // Image with the name of the title in this language
    @Property({ columnType: "text", nullable: true })
    logoPath?: string | null;

    // Width divided by height
    @Property({ columnType: "double precision", nullable: true })
    logoAspectRatio?: number | null;

    @Enum({ items: () => TranslatedField, array: true })
    @Field(() => [TranslatedField], { description: "Changed manually, therefore not overwritten by the metadata source" })
    lockedFields: TranslatedField[] = [];
}
