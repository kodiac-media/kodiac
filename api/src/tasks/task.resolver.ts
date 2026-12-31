import { RequiredPermission } from "@dextinity/cms-api";
import { Args, ID, Mutation, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { SettingsService } from "@src/settings/settings.service";

import { TaskScheduleInput } from "./dto/task-schedule.input";
import { Task } from "./entities/task.entity";
import { TaskName } from "./entities/task.enums";
import { TaskRun } from "./entities/task-run.entity";
import { TaskService } from "./task.service";

@Resolver(() => Task)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class TaskResolver {
    constructor(
        private readonly settingsService: SettingsService,
        private readonly taskService: TaskService,
    ) {}

    @Query(() => [Task])
    tasks(): Promise<Task[]> {
        return this.taskService.getAll();
    }

    @Query(() => Task)
    task(@Args("name", { type: () => TaskName }) name: TaskName): Promise<Task> {
        return this.taskService.get(name);
    }

    @Query(() => TaskRun)
    taskRun(@Args("id", { type: () => ID }) id: string): Promise<TaskRun> {
        return this.taskService.getRun(id);
    }

    @ResolveField(() => String, { description: "Time zone of `time` and `weekday`, for example Europe/Vienna" })
    async timeZone(): Promise<string> {
        return (await this.settingsService.get()).timeZone;
    }

    @ResolveField(() => [TaskRun], { description: "The latest runs first. Their `entries` are only available in `taskRun`." })
    runs(@Parent() { name }: Task): Promise<TaskRun[]> {
        return this.taskService.getRuns(name);
    }

    @Mutation(() => Task, { description: "Runs the task in the background. Does nothing if it is already running." })
    async startTask(@Args("name", { type: () => TaskName }) name: TaskName): Promise<Task> {
        await this.taskService.start(name, { isManual: true });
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
