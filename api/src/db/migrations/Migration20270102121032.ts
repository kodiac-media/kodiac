import { Migration } from "@mikro-orm/migrations";

export class Migration20270102121032 extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "WatchlistEntry" ("id" uuid not null, "viewerId" text not null, "title" uuid not null, "createdAt" timestamp with time zone not null, constraint "WatchlistEntry_pkey" primary key ("id"));`,
        );
        this.addSql(`create index "WatchlistEntry_title_index" on "WatchlistEntry" ("title");`);
        this.addSql(`alter table "WatchlistEntry" add constraint "WatchlistEntry_viewerId_title_unique" unique ("viewerId", "title");`);

        this.addSql(
            `alter table "WatchlistEntry" add constraint "WatchlistEntry_title_foreign" foreign key ("title") references "Title" ("id") on update cascade on delete cascade;`,
        );
    }
}
