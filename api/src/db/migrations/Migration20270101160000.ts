import { Migration } from '@mikro-orm/migrations';

export class Migration20270101160000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Episode" add column "updatedAt" timestamp with time zone not null default now();`);
    this.addSql(`alter table "Episode" alter column "updatedAt" drop default;`);
    this.addSql(`alter table "EpisodeTranslation" add column "lockedFields" text[] not null default '{}';`);
    this.addSql(`alter table "EpisodeTranslation" alter column "lockedFields" drop default;`);
  }

}
