import { BaseEntity, Entity, Enum, ManyToOne, PrimaryKey, Property, Ref, Unique } from "@mikro-orm/postgresql";
import { randomUUID } from "crypto";

import { Episode } from "./episode.entity";
import { Language } from "./library.enums";

@Entity()
@Unique({ properties: ["episode", "language"] })
export class EpisodeTranslation extends BaseEntity {
    @PrimaryKey({ type: "uuid" })
    id: string = randomUUID();

    @ManyToOne(() => Episode, { ref: true, deleteRule: "cascade" })
    episode: Ref<Episode>;

    @Enum({ items: () => Language })
    language: Language;

    @Property({ columnType: "text", nullable: true })
    name?: string | null;

    @Property({ columnType: "text", nullable: true })
    overview?: string | null;
}
