import { Migration } from "@mikro-orm/migrations";

export class Migration20270102005232 extends Migration {
    async up(): Promise<void> {
        this.addSql(`create table "Header" (
            "id" uuid not null default '5f0c1c0e-6c1d-4b8e-9d5b-2f6a3d1e7c40',
            "content" json not null,
            "updatedAt" timestamp with time zone not null,
            constraint "Header_pkey" primary key ("id")
        );`);
    }
}
