import { Migration } from '@mikro-orm/migrations';

export class Migration20270103120000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Season" add column "metadataNumber" integer null;`);
    this.addSql(`alter table "Episode" add column "metadataSeason" integer null, add column "metadataNumber" integer null;`);
  }

}
