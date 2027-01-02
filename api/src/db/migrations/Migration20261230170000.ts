import { Migration } from "@mikro-orm/migrations";

export class Migration20261230170000 extends Migration {
    async up(): Promise<void> {
        this.addSql(`create table "Settings" (
            "id" text not null default 'settings',
            "tmdbAccessToken" text null,
            "storeImages" boolean not null default true,
            "timeZone" text not null default 'Europe/Vienna',
            constraint "Settings_pkey" primary key ("id")
        );`);
    }
}
