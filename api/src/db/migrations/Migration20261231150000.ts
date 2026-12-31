import { Migration } from '@mikro-orm/migrations';

export class Migration20261231150000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Library" add column "bannerTitle" uuid null;`);
    this.addSql(`create index "Library_bannerTitle_index" on "Library" ("bannerTitle");`);
    this.addSql(`alter table "Library" add constraint "Library_bannerTitle_foreign" foreign key ("bannerTitle") references "Title" ("id") on update cascade on delete set null;`);
  }

}
