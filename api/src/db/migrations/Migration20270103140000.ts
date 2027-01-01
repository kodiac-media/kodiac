import { Migration } from '@mikro-orm/migrations';

export class Migration20270103140000 extends Migration {

  async up(): Promise<void> {
    // The next scan loads the metadata of series again, which finds seasons and files that the previous version placed wrongly
    this.addSql(`update "Title" set "metadataLoadedAt" = null where "type" = 'series' and "metadataStatus" = 'matched';`);
  }

}
