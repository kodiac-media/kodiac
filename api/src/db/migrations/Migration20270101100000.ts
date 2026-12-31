import { Migration } from '@mikro-orm/migrations';

export class Migration20270101100000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Title" add column "lockedImages" text[] not null default '{}';`);
    this.addSql(`alter table "Title" alter column "lockedImages" drop default;`);
  }

}
