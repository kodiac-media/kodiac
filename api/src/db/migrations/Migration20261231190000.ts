import { Migration } from '@mikro-orm/migrations';

export class Migration20261231190000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Settings" add column "storeImages" boolean not null default true;`);
  }

}
