import { Migration } from '@mikro-orm/migrations';

export class Migration20261231230000 extends Migration {

  async up(): Promise<void> {
    for (const table of ['Task', 'TaskRun']) {
      this.addSql(`alter table "${table}" drop constraint if exists "${table}_status_check";`);
      this.addSql(`alter table "${table}" add constraint "${table}_status_check" check ("status" in ('neverRun', 'running', 'succeeded', 'failed', 'stopped', 'interrupted'));`);
    }
  }

}
