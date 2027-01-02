import { Migration } from "@mikro-orm/migrations";

export class Migration20270102140156 extends Migration {
    async up(): Promise<void> {
        this.addSql(
            `alter table "TitleTranslation" add column "thumbnailPath" text null, add column "isThumbnailLocked" boolean not null default false;`,
        );
        this.addSql(`alter table "TitleTranslation" alter column "isThumbnailLocked" drop default;`);
        this.addSql(`alter table "PlaybackState" add column "isDismissed" boolean not null default false;`);
        this.addSql(`alter table "PlaybackState" alter column "isDismissed" drop default;`);
        // The next scan loads the thumbnails of existing titles
        this.addSql(`update "Title" set "metadataLoadedAt" = null where "metadataStatus" = 'matched';`);
    }
}
