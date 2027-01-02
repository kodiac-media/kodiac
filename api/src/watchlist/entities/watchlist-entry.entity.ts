import { BaseEntity, Entity, Index, ManyToOne, OptionalProps, PrimaryKey, Property, type Ref, Unique } from "@mikro-orm/postgresql";
import { Title } from "@src/library/entities/title.entity";
import { randomUUID } from "crypto";

/** A movie or series on the list of a viewer. Every viewer has their own list. */
@Entity()
@Unique({ properties: ["viewerId", "title"] })
export class WatchlistEntry extends BaseEntity {
    [OptionalProps]?: "createdAt";

    @PrimaryKey({ type: "uuid" })
    id: string = randomUUID();

    @Property({ columnType: "text" })
    viewerId: string;

    @Index()
    @ManyToOne(() => Title, { ref: true, deleteRule: "cascade" })
    title: Ref<Title>;

    @Property({ columnType: "timestamp with time zone" })
    createdAt: Date = new Date();
}
