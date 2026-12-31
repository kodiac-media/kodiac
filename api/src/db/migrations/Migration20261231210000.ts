import { Migration } from '@mikro-orm/migrations';

export class Migration20261231210000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`create table "TaskRun" ("id" uuid not null, "task" text not null, "isManual" boolean not null, "status" text check ("status" in ('neverRun', 'running', 'succeeded', 'failed', 'interrupted')) not null default 'running', "startedAt" timestamp with time zone not null, "finishedAt" timestamp with time zone null, "problemCount" integer not null default 0, "entries" jsonb not null, "omittedEntryCount" integer not null default 0, constraint "TaskRun_pkey" primary key ("id"));`);
    this.addSql(`create index "TaskRun_task_startedAt_index" on "TaskRun" ("task", "startedAt");`);
  }

}
