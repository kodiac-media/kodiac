import { Migration } from "@mikro-orm/migrations";

export class Migration20270101200000 extends Migration {
    async up(): Promise<void> {
        this.addSql(`create table "TitleRating" (
            "id" uuid not null,
            "title" uuid not null,
            "source" text check ("source" in ('imdb', 'rottenTomatoes', 'rottenTomatoesAudience', 'metacritic', 'letterboxd', 'trakt', 'myAnimeList', 'tmdb')) not null,
            "value" double precision not null,
            "scale" integer not null,
            "voteCount" integer null,
            "loadedAt" timestamp with time zone not null,
            constraint "TitleRating_pkey" primary key ("id")
        );`);
        this.addSql(`alter table "TitleRating" add constraint "TitleRating_title_source_unique" unique ("title", "source");`);
        this.addSql(
            `alter table "TitleRating" add constraint "TitleRating_title_foreign" foreign key ("title") references "Title" ("id") on update cascade on delete cascade;`,
        );

        this.addSql(`alter table "Title" add column "imdbId" text null, add column "ratingsLoadedAt" timestamp with time zone null;`);
        this.addSql(`create index "Title_imdbId_index" on "Title" ("imdbId");`);

        this.addSql(`alter table "Settings"
            add column "mdblistApiKey" text null,
            add column "mainRatingSource" text check ("mainRatingSource" in ('imdb', 'rottenTomatoes', 'rottenTomatoesAudience', 'metacritic', 'letterboxd', 'trakt', 'myAnimeList', 'tmdb')) not null default 'imdb';`);
    }
}
