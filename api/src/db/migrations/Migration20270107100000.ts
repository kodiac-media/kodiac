import { Migration } from "@mikro-orm/migrations";

export class Migration20270107100000 extends Migration {
    async up(): Promise<void> {
        this.addSql(`alter table "TitleTranslation" add column "logoPath" text null, add column "logoAspectRatio" double precision null;`);
        // The next scan loads the logos
        this.addSql(`update "Title" set "metadataLoadedAt" = null where "metadataStatus" = 'matched';`);
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "TitleTranslation" drop column "logoPath", drop column "logoAspectRatio";`);
    }
}
