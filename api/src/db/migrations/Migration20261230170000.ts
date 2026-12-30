import { Migration } from '@mikro-orm/migrations';

export class Migration20261230170000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`create table "Settings" ("id" text not null default 'settings', "tmdbAccessToken" text null, constraint "Settings_pkey" primary key ("id"));`);
  }

}
