import { BaseEntity, Entity, OptionalProps, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { randomUUID } from "crypto";

/** Device that is signed in through the Jellyfin API. */
@Entity()
export class JellyfinSession extends BaseEntity {
    [OptionalProps]?: "createdAt" | "lastUsedAt";

    @PrimaryKey({ type: "uuid" })
    id: string = randomUUID();

    // The token itself is only known to the device
    @Property({ columnType: "text", unique: true })
    tokenHash: string;

    @Property({ columnType: "text" })
    deviceId: string;

    @Property({ columnType: "text" })
    deviceName: string;

    @Property({ columnType: "text" })
    client: string;

    @Property({ columnType: "timestamp with time zone" })
    createdAt: Date = new Date();

    @Property({ columnType: "timestamp with time zone" })
    lastUsedAt: Date = new Date();
}
