import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { LibraryModule } from "@src/library/library.module";
import { SettingsModule } from "@src/settings/settings.module";

import { Task } from "./entities/task.entity";
import { GeneralSettingsResolver } from "./general-settings.resolver";
import { RatingSettingsResolver } from "./rating-settings.resolver";
import { TaskResolver } from "./task.resolver";
import { TaskService } from "./task.service";
import { TaskRunsModule } from "./task-runs.module";

@Module({
    imports: [LibraryModule, SettingsModule, MikroOrmModule.forFeature([Task]), TaskRunsModule],
    providers: [GeneralSettingsResolver, RatingSettingsResolver, TaskResolver, TaskService],
    exports: [TaskService],
})
export class TasksModule {}
