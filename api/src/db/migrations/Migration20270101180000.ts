import { Migration } from '@mikro-orm/migrations';

export class Migration20270101180000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Episode" add column "isStillLocked" boolean not null default false;`);
    this.addSql(`alter table "Episode" alter column "isStillLocked" drop default;`);
  }

}
