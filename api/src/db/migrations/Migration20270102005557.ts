import { Migration } from '@mikro-orm/migrations';

export class Migration20270102005557 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "Title" add column "notFoundReason" text check ("notFoundReason" in ('noResults', 'differentName', 'differentYear', 'missingEntry')) null;`);
  }

}
