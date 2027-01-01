import { Migration } from '@mikro-orm/migrations';

export class Migration20270101200000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Episode" add column "posterPath" text null;`);
  }

}
