import { Migration } from "@mikro-orm/migrations";

export class Migration20261231200000 extends Migration {
    async up(): Promise<void> {
        this.addSql(`create table "Task" (
            "name" text not null,
            "frequency" text check ("frequency" in ('off', 'interval', 'daily', 'weekly')) not null,
            "intervalMinutes" integer not null,
            "time" text not null,
            "weekday" integer not null,
            "status" text check ("status" in ('neverRun', 'running', 'succeeded', 'failed', 'stopped', 'interrupted')) not null default 'neverRun',
            "startedAt" timestamp with time zone null,
            "nextRunAt" timestamp with time zone null,
            constraint "Task_pkey" primary key ("name")
        );`);

        this.addSql(`create table "TaskRun" (
            "id" uuid not null,
            "task" text not null,
            "isManual" boolean not null,
            "status" text check ("status" in ('neverRun', 'running', 'succeeded', 'failed', 'stopped', 'interrupted')) not null default 'running',
            "startedAt" timestamp with time zone not null,
            "finishedAt" timestamp with time zone null,
            "problemCount" integer not null default 0,
            "entries" jsonb not null,
            "omittedEntryCount" integer not null default 0,
            "libraryName" text null,
            constraint "TaskRun_pkey" primary key ("id")
        );`);
        this.addSql(`create index "TaskRun_task_startedAt_index" on "TaskRun" ("task", "startedAt");`);

        this.addSql(`alter table "Library" add column "scanRun" uuid null;`);
        this.addSql(`create index "Library_scanRun_index" on "Library" ("scanRun");`);
        this.addSql(
            `alter table "Library" add constraint "Library_scanRun_foreign" foreign key ("scanRun") references "TaskRun" ("id") on update cascade on delete set null;`,
        );
    }
}
