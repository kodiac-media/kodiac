import { Migration } from '@mikro-orm/migrations';

export class Migration20270103160000 extends Migration {

  async up(): Promise<void> {
    // The next scan loads the metadata of series again, which also finds episodes whose names are spelled differently
    this.addSql(`update "Title" set "metadataLoadedAt" = null where "type" = 'series' and "metadataStatus" = 'matched';`);
  }

}
