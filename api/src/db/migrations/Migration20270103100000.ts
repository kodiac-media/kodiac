import { Migration } from '@mikro-orm/migrations';

export class Migration20270103100000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "MediaFile" add column "isAssignedManually" boolean not null default false;`);
    this.addSql(`alter table "MediaFile" alter column "isAssignedManually" drop default;`);
  }

}
