import { Migration } from '@mikro-orm/migrations';

export class Migration20270106100000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`create table "TitleRating" ("id" uuid not null, "title" uuid not null, "source" text check ("source" in ('imdb', 'rottenTomatoes', 'rottenTomatoesAudience', 'metacritic', 'letterboxd', 'trakt', 'myAnimeList', 'tmdb')) not null, "value" double precision not null, "scale" integer not null, "voteCount" integer null, "loadedAt" timestamp with time zone not null, constraint "TitleRating_pkey" primary key ("id"));`);
    this.addSql(`alter table "TitleRating" add constraint "TitleRating_title_source_unique" unique ("title", "source");`);
    this.addSql(`alter table "TitleRating" add constraint "TitleRating_title_foreign" foreign key ("title") references "Title" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "Settings" add column "mdblistApiKey" text null, add column "mainRatingSource" text check ("mainRatingSource" in ('imdb', 'rottenTomatoes', 'rottenTomatoesAudience', 'metacritic', 'letterboxd', 'trakt', 'myAnimeList', 'tmdb')) not null default 'imdb';`);
    this.addSql(`alter table "Title" add column "imdbId" text null, add column "ratingsLoadedAt" timestamp with time zone null;`);
    this.addSql(`create index "Title_imdbId_index" on "Title" ("imdbId");`);
    // The next scan loads the IMDb ID and the rating
    this.addSql(`update "Title" set "metadataLoadedAt" = null where "metadataStatus" = 'matched';`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table "TitleRating";`);
    this.addSql(`alter table "Settings" drop column "mdblistApiKey", drop column "mainRatingSource";`);
    this.addSql(`alter table "Title" drop column "imdbId", drop column "ratingsLoadedAt";`);
  }

}
