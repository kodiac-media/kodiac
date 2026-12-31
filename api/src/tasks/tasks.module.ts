import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { LibraryModule } from "@src/library/library.module";

import { Task } from "./entities/task.entity";
import { TaskResolver } from "./task.resolver";
import { TaskService } from "./task.service";

@Module({
    imports: [LibraryModule, MikroOrmModule.forFeature([Task])],
    providers: [TaskResolver, TaskService],
})
export class TasksModule {}
