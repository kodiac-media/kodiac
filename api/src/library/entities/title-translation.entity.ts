import { BaseEntity, Entity, Enum, ManyToOne, OptionalProps, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { Language, TranslatedField } from "./library.enums";
import { Title } from "./title.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["title", "language"] })
export class TitleTranslation extends BaseEntity {
    [OptionalProps]?: "genres" | "lockedFields";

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

    @Property({ type: "array", columnType: "text[]" })
    @Field(() => [String])
    genres: string[] = [];

    @Enum({ items: () => TranslatedField, array: true })
    @Field(() => [TranslatedField], { description: "Changed manually, therefore not overwritten by the metadata source" })
    lockedFields: TranslatedField[] = [];
}
