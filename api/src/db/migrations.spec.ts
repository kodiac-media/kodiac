import { readdirSync, readFileSync } from "fs";
import path from "path";
import { preProcessFile } from "typescript";
import { describe, expect, it } from "vitest";

import { UpOnlyMigrationGenerator } from "./up-only-migration-generator";

const folder = path.resolve(__dirname, "migrations");

describe("migrations", () => {
    it.each(readdirSync(folder))("%s has no down migration", async (file) => {
        const migrations = Object.values<new (...args: unknown[]) => object>(await import(path.join(folder, file)));

        expect(migrations).toHaveLength(1);
        for (const migration of migrations) {
            expect(Object.hasOwn(migration.prototype, "down"), "Migrations are never reverted, remove `down`").toBe(false);
            expect(Object.hasOwn(new migration(), "down"), "Migrations are never reverted, remove `down`").toBe(false);
        }
    });

    it.each(readdirSync(folder))("%s imports no other code", (file) => {
        // Also finds `require`, `import()` and `export from`
        const { importedFiles } = preProcessFile(readFileSync(path.join(folder, file), "utf8"), true, true);

        expect(
            importedFiles.map(({ fileName }) => fileName),
            "Migrations have to run even after other code was changed or deleted, so copy what you need into the migration",
        ).toEqual(["@mikro-orm/migrations"]);
    });

    it("are generated without a down migration", () => {
        const generate = UpOnlyMigrationGenerator.prototype.generateMigrationFile;
        const generator = Object.create(UpOnlyMigrationGenerator.prototype);
        const file = generate.call(generator, "MigrationTest", { up: ["select 1;"], down: ["select 2;"] });

        expect(file).toContain("select 1;");
        expect(file).not.toContain("down");
    });
});
