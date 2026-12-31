import { RequiredPermission } from "@dextinity/cms-api";
import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";

import { TaskScheduleInput } from "./dto/task-schedule.input";
import { Task } from "./entities/task.entity";
import { TaskName } from "./entities/task.enums";
import { TaskService } from "./task.service";

@Resolver(() => Task)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class TaskResolver {
    constructor(private readonly taskService: TaskService) {}

    @Query(() => [Task])
    tasks(): Promise<Task[]> {
        return this.taskService.getAll();
    }

    @Query(() => Task)
    task(@Args("name", { type: () => TaskName }) name: TaskName): Promise<Task> {
        return this.taskService.get(name);
    }

    @Mutation(() => Task, { description: "Runs the task in the background. Does nothing if it is already running." })
    async startTask(@Args("name", { type: () => TaskName }) name: TaskName): Promise<Task> {
        await this.taskService.start(name);
        return this.taskService.get(name);
    }

    @Mutation(() => Task)
    async updateTaskSchedule(
        @Args("name", { type: () => TaskName }) name: TaskName,
        @Args("input", { type: () => TaskScheduleInput }) input: TaskScheduleInput,
    ): Promise<Task> {
        await this.taskService.updateSchedule(name, { ...input });
        return this.taskService.get(name);
    }
}
