import { BaseEntity, Collection, Entity, ManyToOne, OneToMany, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, ID, Int, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { Episode } from "./episode.entity";
import { Title } from "./title.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["title", "number"] })
export class Season extends BaseEntity {
    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Title, { ref: true, deleteRule: "cascade" })
    title: Ref<Title>;

    @Property({ columnType: "integer" })
    @Field(() => Int, { description: "0 for specials" })
    number: number;

    @Property({ columnType: "text", nullable: true })
    posterPath?: string | null;

    @OneToMany(() => Episode, (episode) => episode.season, { orderBy: { number: "asc" } })
    episodes = new Collection<Episode>(this);
}
