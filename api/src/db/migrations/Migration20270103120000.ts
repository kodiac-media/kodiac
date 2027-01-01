import { Migration } from '@mikro-orm/migrations';

export class Migration20270103120000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Season" add column "metadataNumber" integer null;`);
    this.addSql(`alter table "Episode" add column "metadataSeason" integer null, add column "metadataNumber" integer null;`);
    // The next scan loads the metadata of series again, which finds seasons and files that the previous version placed wrongly
    this.addSql(`update "Title" set "metadataLoadedAt" = null where "type" = 'series' and "metadataStatus" = 'matched';`);
  }

}
