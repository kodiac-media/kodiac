import { DependenciesService } from "@dextinity/cms-api";
import { CreateRequestContext, MikroORM } from "@mikro-orm/postgresql";
import { Inject, Logger } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { DefaultSiteService } from "@src/default-site/default-site.service";
import { SettingsService } from "@src/settings/settings.service";
import { TaskService } from "@src/tasks/task.service";
import { Command, CommandRunner } from "nest-commander";

import { LibraryFixtureService } from "./library-fixture.service";

@Command({ name: "fixtures", description: "Deletes all data and creates libraries for the folders in the media root. Only for development." })
export class FixturesCommand extends CommandRunner {
    private readonly logger = new Logger(FixturesCommand.name);

    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly orm: MikroORM,
        private readonly defaultSiteService: DefaultSiteService,
        private readonly dependenciesService: DependenciesService,
        private readonly libraryFixtureService: LibraryFixtureService,
        private readonly settingsService: SettingsService,
        private readonly taskService: TaskService,
    ) {
        super();
    }

    @CreateRequestContext()
    async run(): Promise<void> {
        if (!this.config.debug) {
            throw new Error("Fixtures delete all data, so they cannot be used in production");
        }

        // First, so that nothing is deleted if the media service is not running
        const libraries = await this.libraryFixtureService.find();

        this.logger.log("Resetting the database...");
        await this.resetDatabase();

        this.logger.log("Creating pages and tasks...");
        await this.dependenciesService.createViews();
        await this.defaultSiteService.createMissing();
        await this.taskService.addMissingTasks();

        this.logger.log("Creating and scanning libraries...");
        await this.libraryFixtureService.create(libraries);
    }

    /** Keeps the TMDB token and the MDBList key, because they have to be copied from the accounts. */
    private async resetDatabase(): Promise<void> {
        const connection = this.orm.em.getConnection();
        const [{ hasSettings }] = await connection.execute(`SELECT to_regclass('public."Settings"') IS NOT NULL AS "hasSettings"`);
        // All columns, because the database can be older than the one for the key
        const [settings] = hasSettings ? await connection.execute(`SELECT * FROM "Settings"`) : [];

        // Also removes functions and extensions, which the migrations create again
        await connection.execute(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`);
        await this.orm.getMigrator().up();

        const { tmdbAccessToken, mdblistApiKey } = settings ?? {};
        if (tmdbAccessToken || mdblistApiKey) {
            await this.settingsService.update({ tmdbAccessToken, mdblistApiKey });
        }
    }
}
