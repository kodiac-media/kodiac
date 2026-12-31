import { Migration } from '@mikro-orm/migrations';

export class Migration20261231180000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Library" add column "folders" text[] null;`);
    this.addSql(`update "Library" set "folders" = array["folder"];`);
    this.addSql(`alter table "Library" alter column "folders" set not null;`);
    // Paths were relative to the folder of the library
    this.addSql(`update "MediaFile" set "path" = "Library"."folder" || '/' || "MediaFile"."path" from "Library" where "Library"."id" = "MediaFile"."library";`);
    this.addSql(`alter table "Library" drop column "folder";`);
  }

}
