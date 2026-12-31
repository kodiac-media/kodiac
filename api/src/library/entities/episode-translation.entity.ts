import { BaseEntity, Entity, Enum, ManyToOne, OptionalProps, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { Episode } from "./episode.entity";
import { Language, TranslatedField } from "./library.enums";

@Entity()
@ObjectType()
@Unique({ properties: ["episode", "language"] })
export class EpisodeTranslation extends BaseEntity {
    [OptionalProps]?: "lockedFields";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Episode, { ref: true, deleteRule: "cascade" })
    episode: Ref<Episode>;

    @Enum({ items: () => Language })
    @Field(() => Language)
    language: Language;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true })
    name?: string | null;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true })
    overview?: string | null;

    @Enum({ items: () => TranslatedField, array: true })
    @Field(() => [TranslatedField], { description: "Changed manually, therefore not overwritten by the metadata source" })
    lockedFields: TranslatedField[] = [];
}
