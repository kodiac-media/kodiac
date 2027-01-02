import { Migration } from "@mikro-orm/migrations";

interface StoredBlock {
    data: unknown;
    index: Array<{ jsonPath: string }>;
}

/** Removes the stage of the pages and everything from the DAM. Only the tables of the DAM stay, because later migrations of Dextinity still change them. */
export class Migration20270102115200 extends Migration {
    async up(): Promise<void> {
        for (const [table, column] of [
            ["Page", "content"],
            ["Page", "seo"],
            ["Link", "content"],
            ["Header", "content"],
            ["Footer", "content"],
        ]) {
            const rows = (await this.execute(`select "id", "${column}" as "block" from "${table}"`)) as Array<{ id: string; block: StoredBlock }>;
            for (const { id, block } of rows) {
                const migrated = JSON.stringify(removeDam(block, column));
                if (migrated !== JSON.stringify(block)) {
                    await this.execute(`update "${table}" set "${column}" = ? where "id" = ?`, [migrated, id]);
                }
            }
        }

        // The views for the dependencies of blocks use the column. `createBlockIndexViews` creates them again after the migrations.
        this.addSql(`alter table "Page" drop column "stage" cascade;`);
        this.addSql(`truncate "DamSettings", "DamMediaAlternative", "DamFile", "DamFileImage", "DamFolder";`);
        this.addSql(`delete from "DextinityUserPermission" where "permission" = 'dam';`);
    }
}

function removeDam({ data, index, ...rest }: StoredBlock, column: string): StoredBlock {
    // The index refers to blocks by their path, which changes when a block before them is removed
    const newPaths = new Map<string, string>();

    const migrate = (value: unknown, oldPath: string, newPath: string): unknown => {
        newPaths.set(oldPath, newPath);

        if (Array.isArray(value)) {
            const items: unknown[] = [];
            value.forEach((item, position) => {
                const isMediaBlock = column === "content" && oldPath === "root.blocks" && item?.type === "media";
                if (!isMediaBlock && item?.type !== "damFileDownload") {
                    items.push(migrate(item, `${oldPath}.${position}`, `${newPath}.${items.length}`));
                }
            });
            return items;
        }

        if (typeof value !== "object" || value === null) {
            return value;
        }

        const entries = Object.entries(value).filter(([key]) => !(column === "seo" && oldPath === "root" && key === "openGraphImage"));
        const migrated = Object.fromEntries(entries.map(([key, child]) => [key, migrate(child, `${oldPath}.${key}`, `${newPath}.${key}`)]));

        // A link must not be empty, so it becomes an internal link without a page, which the site doesn't show as a link
        if (migrated.activeType === "damFileDownload" && Array.isArray(migrated.attachedBlocks)) {
            migrated.activeType = "internal";
            if (!migrated.attachedBlocks.some(({ type }) => type === "internal")) {
                migrated.attachedBlocks.push({ type: "internal", props: {} });
            }
        }
        return migrated;
    };

    return {
        ...rest,
        data: migrate(data, "root", "root"),
        index: index.flatMap((entry) => {
            const jsonPath = newPaths.get(entry.jsonPath);
            return jsonPath === undefined ? [] : [{ ...entry, jsonPath }];
        }),
    };
}
