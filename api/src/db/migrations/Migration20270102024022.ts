import { Migration } from "@mikro-orm/migrations";

export class Migration20270102024022 extends Migration {
    async up(): Promise<void> {
        this.addSql(
            `create table "JellyfinSession" ("id" uuid not null, "tokenHash" text not null, "deviceId" text not null, "deviceName" text not null, "client" text not null, "createdAt" timestamp with time zone not null, "lastUsedAt" timestamp with time zone not null, constraint "JellyfinSession_pkey" primary key ("id"));`,
        );
        this.addSql(`alter table "JellyfinSession" add constraint "JellyfinSession_tokenHash_unique" unique ("tokenHash");`);

        this.addSql(
            `alter table "Settings" add column "isJellyfinEnabled" boolean not null default false, add column "jellyfinUsername" text null, add column "jellyfinPasswordHash" text null;`,
        );
    }
}
