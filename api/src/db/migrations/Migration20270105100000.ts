import { Migration } from '@mikro-orm/migrations';

export class Migration20270105100000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "TaskRun" add column "libraryName" text null;`);
    this.addSql(`alter table "Library" add column "scanRun" uuid null;`);
    this.addSql(`alter table "Library" add constraint "Library_scanRun_foreign" foreign key ("scanRun") references "TaskRun" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "Library_scanRun_index" on "Library" ("scanRun");`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "Library" drop column "scanRun";`);
    this.addSql(`alter table "TaskRun" drop column "libraryName";`);
  }

}
