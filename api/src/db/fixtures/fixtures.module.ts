import { DependenciesModule } from "@dextinity/cms-api";
import { Module } from "@nestjs/common";
import { DefaultSiteModule } from "@src/default-site/default-site.module";
import { LibraryModule } from "@src/library/library.module";
import { MediaModule } from "@src/media/media.module";
import { SettingsModule } from "@src/settings/settings.module";
import { TasksModule } from "@src/tasks/tasks.module";

import { FixturesCommand } from "./fixtures.command";
import { LibraryFixtureService } from "./library-fixture.service";

@Module({
    imports: [DefaultSiteModule, DependenciesModule, LibraryModule, MediaModule, SettingsModule, TasksModule],
    providers: [FixturesCommand, LibraryFixtureService],
})
export class FixturesModule {}
