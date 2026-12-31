import { Migration } from '@mikro-orm/migrations';

export class Migration20261231220000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Settings" add column "timeZone" text not null default 'Europe/Vienna';`);
    this.addSql(`alter table "Task" drop column "timeZone";`);
  }

}
