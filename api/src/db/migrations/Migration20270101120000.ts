import { Migration } from '@mikro-orm/migrations';

export class Migration20270101120000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "MediaFile" add column "trackSettings" jsonb not null default '{}';`);
    this.addSql(`alter table "MediaFile" alter column "trackSettings" drop default;`);
  }

}
