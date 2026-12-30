import { Migration } from '@mikro-orm/migrations';

export class Migration20261230153902 extends Migration {

  async up(): Promise<void> {
    this.addSql(`create table "Library" ("id" uuid not null, "name" text not null, "type" text check ("type" in ('movies', 'series', 'anime')) not null, "folder" text not null, "scanStatus" text check ("scanStatus" in ('idle', 'running', 'failed')) not null default 'idle', "scanError" text check ("scanError" in ('mediaServiceUnavailable', 'folderNotFound', 'folderEmpty', 'interrupted', 'unknown')) null, "scannedAt" timestamp with time zone null, "createdAt" timestamp with time zone not null, "updatedAt" timestamp with time zone not null, constraint "Library_pkey" primary key ("id"));`);
    this.addSql(`alter table "Library" add constraint "Library_folder_unique" unique ("folder");`);

    this.addSql(`create table "Title" ("id" uuid not null, "library" uuid not null, "type" text check ("type" in ('movie', 'series')) not null, "detectedName" text not null, "detectedYear" integer null, "detectedKey" text not null, "sortName" text not null, "originalName" text null, "year" integer null, "runtimeMinutes" integer null, "posterPath" text null, "backdropPath" text null, "seasonEpisodeCounts" jsonb not null, "metadataStatus" text check ("metadataStatus" in ('pending', 'matched', 'notFound', 'failed')) not null default 'pending', "metadataId" text null, "metadataLoadedAt" timestamp with time zone null, "createdAt" timestamp with time zone not null, "updatedAt" timestamp with time zone not null, constraint "Title_pkey" primary key ("id"));`);
    this.addSql(`alter table "Title" add constraint "Title_library_type_detectedKey_unique" unique ("library", "type", "detectedKey");`);

    this.addSql(`create table "Season" ("id" uuid not null, "title" uuid not null, "number" integer not null, "posterPath" text null, constraint "Season_pkey" primary key ("id"));`);
    this.addSql(`alter table "Season" add constraint "Season_title_number_unique" unique ("title", "number");`);

    this.addSql(`create table "Episode" ("id" uuid not null, "season" uuid not null, "number" integer not null, "airDate" date null, "runtimeMinutes" integer null, "stillPath" text null, constraint "Episode_pkey" primary key ("id"));`);
    this.addSql(`alter table "Episode" add constraint "Episode_season_number_unique" unique ("season", "number");`);

    this.addSql(`create table "EpisodeTranslation" ("id" uuid not null, "episode" uuid not null, "language" text check ("language" in ('de', 'en')) not null, "name" text null, "overview" text null, constraint "EpisodeTranslation_pkey" primary key ("id"));`);
    this.addSql(`alter table "EpisodeTranslation" add constraint "EpisodeTranslation_episode_language_unique" unique ("episode", "language");`);

    this.addSql(`create table "MediaFile" ("id" uuid not null, "library" uuid not null, "path" text not null, "size" bigint not null, "modifiedAtMs" bigint not null, "problem" text check ("problem" in ('notRecognized', 'unreadable')) null, "title" uuid null, "detectedSeason" integer null, "detectedEpisodes" jsonb not null, "container" text null, "durationMs" integer null, "bitRate" bigint null, "videoStreams" jsonb not null, "audioStreams" jsonb not null, "subtitleStreams" jsonb not null, "createdAt" timestamp with time zone not null, constraint "MediaFile_pkey" primary key ("id"));`);
    this.addSql(`create index "MediaFile_title_index" on "MediaFile" ("title");`);
    this.addSql(`alter table "MediaFile" add constraint "MediaFile_library_path_unique" unique ("library", "path");`);

    this.addSql(`create table "MediaFile_episodes" ("mediaFile" uuid not null, "episode" uuid not null, constraint "MediaFile_episodes_pkey" primary key ("mediaFile", "episode"));`);

    this.addSql(`create table "TitleTranslation" ("id" uuid not null, "title" uuid not null, "language" text check ("language" in ('de', 'en')) not null, "name" text null, "overview" text null, "genres" text[] not null, "lockedFields" text[] not null, constraint "TitleTranslation_pkey" primary key ("id"));`);
    this.addSql(`alter table "TitleTranslation" add constraint "TitleTranslation_title_language_unique" unique ("title", "language");`);

    this.addSql(`alter table "Title" add constraint "Title_library_foreign" foreign key ("library") references "Library" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "Season" add constraint "Season_title_foreign" foreign key ("title") references "Title" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "Episode" add constraint "Episode_season_foreign" foreign key ("season") references "Season" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "EpisodeTranslation" add constraint "EpisodeTranslation_episode_foreign" foreign key ("episode") references "Episode" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "MediaFile" add constraint "MediaFile_library_foreign" foreign key ("library") references "Library" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "MediaFile" add constraint "MediaFile_title_foreign" foreign key ("title") references "Title" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "MediaFile_episodes" add constraint "MediaFile_episodes_mediaFile_foreign" foreign key ("mediaFile") references "MediaFile" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "MediaFile_episodes" add constraint "MediaFile_episodes_episode_foreign" foreign key ("episode") references "Episode" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "TitleTranslation" add constraint "TitleTranslation_title_foreign" foreign key ("title") references "Title" ("id") on update cascade on delete cascade;`);
  }
}
