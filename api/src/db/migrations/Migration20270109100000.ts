import { Migration } from "@mikro-orm/migrations";

export class Migration20270109100000 extends Migration {
    async up(): Promise<void> {
        this.addSql(`alter table "TitleTranslation" add column "isLogoLocked" boolean not null default false;`);
        this.addSql(`alter table "TitleTranslation" alter column "isLogoLocked" drop default;`);
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "TitleTranslation" drop column "isLogoLocked";`);
    }
}
