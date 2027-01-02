import { Migration } from "@mikro-orm/migrations";

export class Migration20270102153524 extends Migration {
    async up(): Promise<void> {
        this.addSql(`alter table "PageTreeNode" add column "icon" text null;`);
    }
}
