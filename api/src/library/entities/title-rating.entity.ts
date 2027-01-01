import { BaseEntity, Entity, Enum, ManyToOne, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, Float, ID, Int, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { RatingSource } from "./library.enums";
import { Title } from "./title.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["title", "source"] })
export class TitleRating extends BaseEntity {
    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Title, { ref: true, deleteRule: "cascade" })
    title: Ref<Title>;

    @Enum({ items: () => RatingSource })
    @Field(() => RatingSource)
    source: RatingSource;

    @Property({ columnType: "double precision" })
    @Field(() => Float)
    value: number;

    @Property({ columnType: "integer" })
    @Field(() => Int, { description: "Best possible value" })
    scale: number;

    @Property({ columnType: "integer", nullable: true })
    @Field(() => Int, { nullable: true })
    voteCount?: number | null;

    @Property({ columnType: "timestamp with time zone" })
    @Field()
    loadedAt: Date;
}
