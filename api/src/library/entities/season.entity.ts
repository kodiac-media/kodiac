import { BaseEntity, Collection, Entity, ManyToOne, OneToMany, OptionalProps, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { Field, ID, Int, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";

import { Episode } from "./episode.entity";
import { Title } from "./title.entity";

@Entity()
@ObjectType()
@Unique({ properties: ["title", "number"] })
export class Season extends BaseEntity {
    [OptionalProps]?: "isPosterLocked";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @ManyToOne(() => Title, { ref: true, deleteRule: "cascade" })
    title: Ref<Title>;

    @Property({ columnType: "integer" })
    @Field(() => Int, { description: "0 for specials" })
    number: number;

    // Differs if a season of the metadata source was split
    @Property({ columnType: "integer", nullable: true })
    metadataNumber?: number | null;

    @Property({ columnType: "text", nullable: true })
    posterPath?: string | null;

    @Property({ columnType: "boolean" })
    @Field({ description: "Chosen manually, therefore not overwritten by the metadata source" })
    isPosterLocked: boolean = false;

    @OneToMany(() => Episode, (episode) => episode.season, { orderBy: { number: "asc" } })
    episodes = new Collection<Episode>(this);

    /** Falls back to the poster of the series. */
    async loadPosterPath(): Promise<string | null | undefined> {
        return this.posterPath || (await this.title.loadOrFail()).posterPath;
    }

    /** Scans keep the poster. */
    choosePoster(path: string): void {
        this.posterPath = path;
        this.isPosterLocked = true;
    }
}
