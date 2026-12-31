import { Migration } from '@mikro-orm/migrations';

export class Migration20261231170000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Library" drop constraint if exists "Library_type_check";`);
    this.addSql(`alter table "Library" add constraint "Library_type_check" check ("type" in ('movies', 'series', 'anime', 'mixed'));`);
    this.addSql(`alter table "Library" add column "scannedType" text check ("scannedType" in ('movies', 'series', 'anime', 'mixed')) null;`);
    this.addSql(`update "Library" set "scannedType" = "type";`);
  }

}
