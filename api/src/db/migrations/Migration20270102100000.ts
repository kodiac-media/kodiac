import { Migration } from '@mikro-orm/migrations';

export class Migration20270102100000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Season" add column "isPosterLocked" boolean not null default false;`);
    this.addSql(`alter table "Season" alter column "isPosterLocked" drop default;`);
    // Posters were chosen per episode before, the last one is kept for the season
    this.addSql(`
      update "Season" set "posterPath" = "chosen"."posterPath", "isPosterLocked" = true
      from (select distinct on ("season") "season", "posterPath" from "Episode" where "posterPath" is not null order by "season", "updatedAt" desc) as "chosen"
      where "chosen"."season" = "Season"."id";
    `);
    this.addSql(`alter table "Episode" drop column "posterPath";`);
  }

}
