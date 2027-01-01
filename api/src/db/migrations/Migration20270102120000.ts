import { Migration } from '@mikro-orm/migrations';

export class Migration20270102120000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Episode" add column "isInMetadataSource" boolean not null default false;`);
    this.addSql(`alter table "Episode" alter column "isInMetadataSource" drop default;`);
    // The next scan loads the metadata of series again, which adds the episodes without a file
    this.addSql(`update "Title" set "metadataLoadedAt" = null where "type" = 'series' and "metadataStatus" = 'matched';`);
  }

}
