import { TSMigrationGenerator } from "@mikro-orm/migrations";

/** Leaves out `down`, because migrations are never reverted. */
export class UpOnlyMigrationGenerator extends TSMigrationGenerator {
    generateMigrationFile(className: string, diff: { up: string[]; down: string[] }): string {
        return super.generateMigrationFile(className, { up: diff.up, down: [] });
    }
}
