import { Migration } from '@mikro-orm/migrations';

export class Migration20270102005555 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table "AnimeName" ("id" uuid not null, "key" text not null, "type" text check ("type" in ('movie', 'series')) not null, "isOfficial" boolean not null, "anidbId" integer not null, "metadataId" text not null, "season" integer null, "episodeOffset" integer not null, constraint "AnimeName_pkey" primary key ("id"));`);
    this.addSql(`create index "AnimeName_key_type_index" on "AnimeName" ("key", "type");`);

    this.addSql(`alter table "Title" add column "matchSource" text check ("matchSource" in ('manual', 'path', 'anidb', 'search')) null, add column "isMatchOutdated" boolean not null default false;`);
    this.addSql(`alter table "Title" alter column "isMatchOutdated" drop default;`);
    // Without AniDB, all titles were found with a search. A scan corrects those with an ID in the path.
    this.addSql(`update "Title" set "matchSource" = 'search' where "metadataStatus" = 'matched';`);

    this.addSql(`alter table "MediaFile" add column "animeKey" text null;`);
    this.addSql(`alter table "Library" add column "scannedAnimeListAt" timestamp with time zone null;`);
    this.addSql(`alter table "Settings" add column "isAnimeListUsed" boolean not null default true, add column "animeListLoadedAt" timestamp with time zone null, add column "animeListRequestedAt" timestamp with time zone null;`);
  }

}
