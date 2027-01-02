import { Migration } from '@mikro-orm/migrations';

export class Migration20270102005556 extends Migration {

  override async up(): Promise<void> {
    // The next scan loads the seasons again, because their episodes and files can be placed differently
    this.addSql(`update "Title" set "metadataLoadedAt" = null where "type" = 'series' and "metadataStatus" = 'matched';`);
  }

}
