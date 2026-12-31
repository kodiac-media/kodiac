import { Migration } from '@mikro-orm/migrations';

export class Migration20261231200000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`create table "Task" ("name" text not null, "frequency" text check ("frequency" in ('off', 'interval', 'daily', 'weekly')) not null, "intervalMinutes" integer not null, "time" text not null, "weekday" integer not null, "timeZone" text not null, "status" text check ("status" in ('neverRun', 'running', 'succeeded', 'failed', 'interrupted')) not null default 'neverRun', "startedAt" timestamp with time zone null, "nextRunAt" timestamp with time zone null, constraint "Task_pkey" primary key ("name"));`);
  }

}
