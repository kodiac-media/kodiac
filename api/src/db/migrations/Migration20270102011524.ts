import { Migration } from '@mikro-orm/migrations';

export class Migration20270102011524 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "Title" add column "episodeOrder" jsonb null;`);
    // The next scan loads the seasons again and finds the order
    this.addSql(`update "Title" set "metadataLoadedAt" = null where "type" = 'series' and "metadataStatus" = 'matched';`);
  }

}
