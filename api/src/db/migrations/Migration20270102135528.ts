import { Migration } from "@mikro-orm/migrations";

export class Migration20270102135528 extends Migration {
    override async up(): Promise<void> {
        this.addSql(`alter table "Task" add column "skipReason" jsonb null;`);
        this.addSql(`alter table "Task" drop constraint if exists "Task_status_check";`);
        this.addSql(
            `alter table "Task" add constraint "Task_status_check" check ("status" in ('neverRun', 'running', 'succeeded', 'skipped', 'failed', 'stopped', 'interrupted'));`,
        );
        this.addSql(`alter table "TaskRun" add column "skipReason" jsonb null;`);
        this.addSql(`alter table "TaskRun" drop constraint if exists "TaskRun_status_check";`);
        this.addSql(
            `alter table "TaskRun" add constraint "TaskRun_status_check" check ("status" in ('neverRun', 'running', 'succeeded', 'skipped', 'failed', 'stopped', 'interrupted'));`,
        );
    }
}
