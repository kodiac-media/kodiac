import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";

import { TaskRun } from "./entities/task-run.entity";
import { TaskRunService } from "./task-run.service";

/** Separate from `TasksModule`, which needs the modules that record runs themselves */
@Module({
    imports: [MikroOrmModule.forFeature([TaskRun])],
    providers: [TaskRunService],
    exports: [TaskRunService],
})
export class TaskRunsModule {}
