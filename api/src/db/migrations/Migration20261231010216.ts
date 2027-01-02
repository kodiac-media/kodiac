import { Migration } from "@mikro-orm/migrations";

export class Migration20261231010216 extends Migration {
    async up(): Promise<void> {
        this.addSql(`create table "PlaybackState" (
            "id" uuid not null,
            "viewerId" text not null,
            "title" uuid null,
            "episode" uuid null,
            "positionMs" integer not null,
            "durationMs" integer not null,
            "isWatched" boolean not null,
            "lastWatchedAt" timestamp with time zone not null,
            "edition" text not null default '',
            constraint "PlaybackState_pkey" primary key ("id"),
            constraint playback_state_item_check check (num_nonnulls("title", "episode") = 1)
        );`);
        this.addSql(`create index "PlaybackState_title_index" on "PlaybackState" ("title");`);
        this.addSql(`create index "PlaybackState_episode_index" on "PlaybackState" ("episode");`);
        this.addSql(`alter table "PlaybackState" add constraint "PlaybackState_viewerId_episode_unique" unique ("viewerId", "episode");`);
        this.addSql(
            `alter table "PlaybackState" add constraint "PlaybackState_viewerId_title_edition_unique" unique ("viewerId", "title", "edition");`,
        );
        this.addSql(
            `alter table "PlaybackState" add constraint "PlaybackState_title_foreign" foreign key ("title") references "Title" ("id") on update cascade on delete cascade;`,
        );
        this.addSql(
            `alter table "PlaybackState" add constraint "PlaybackState_episode_foreign" foreign key ("episode") references "Episode" ("id") on update cascade on delete cascade;`,
        );
    }
}
