import { Migration } from "@mikro-orm/migrations";

export class Migration20270102014731 extends Migration {
    async up(): Promise<void> {
        this.addSql(`create table "Footer" (
            "id" uuid not null default '067e6668-96f1-40b3-9117-353783d474e3',
            "content" json not null,
            "updatedAt" timestamp with time zone not null,
            constraint "Footer_pkey" primary key ("id")
        );`);
    }
}
