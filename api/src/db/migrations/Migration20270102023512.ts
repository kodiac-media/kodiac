import { Migration } from '@mikro-orm/migrations';

export class Migration20270102023512 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table "MediaFile" add column "ignoredFileProblem" text check ("ignoredFileProblem" in ('unknownEpisode', 'tooShort', 'tooLong')) null;`);
  }

}
