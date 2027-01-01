import { Migration } from '@mikro-orm/migrations';

export class Migration20270104100000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "MediaFile" add column "detectedEdition" text null, add column "manualEdition" text null;`);

    this.addSql(`alter table "PlaybackState" add column "edition" text not null default '';`);
    this.addSql(`alter table "PlaybackState" drop constraint "PlaybackState_viewerId_title_unique";`);
    this.addSql(`alter table "PlaybackState" add constraint "PlaybackState_viewerId_title_edition_unique" unique ("viewerId", "title", "edition");`);

    // The next scan reads all paths again, which finds the editions
    this.addSql(`update "Library" set "scannedType" = null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "PlaybackState" drop constraint "PlaybackState_viewerId_title_edition_unique";`);
    this.addSql(`delete from "PlaybackState" where "edition" <> '';`);
    this.addSql(`alter table "PlaybackState" add constraint "PlaybackState_viewerId_title_unique" unique ("viewerId", "title");`);
    this.addSql(`alter table "PlaybackState" drop column "edition";`);
    this.addSql(`alter table "MediaFile" drop column "detectedEdition", drop column "manualEdition";`);
  }

}
