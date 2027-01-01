import { RequiredPermission } from "@dextinity/cms-api";
import { Args, ID, Mutation, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { SettingsService } from "@src/settings/settings.service";

import { TaskScheduleInput } from "./dto/task-schedule.input";
import { Task } from "./entities/task.entity";
import { TaskName } from "./entities/task.enums";
import { TaskRun } from "./entities/task-run.entity";
import { TaskService } from "./task.service";
import { TaskRunService } from "./task-run.service";

@Resolver(() => Task)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class TaskResolver {
    constructor(
        private readonly settingsService: SettingsService,
        private readonly taskRunService: TaskRunService,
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
        return this.taskRunService.get(id);
    }

    @ResolveField(() => String, { description: "Time zone of `time` and `weekday`, for example Europe/Vienna" })
    async timeZone(): Promise<string> {
        return (await this.settingsService.get()).timeZone;
    }

    @ResolveField(() => Boolean, { description: "The task was stopped, but still finishes its current step" })
    isStopping(@Parent() { name }: Task): boolean {
        return this.taskService.isStopping(name);
    }

    @ResolveField(() => [TaskRun], { description: "The latest runs first. Their `entries` are only available in `taskRun`." })
    runs(@Parent() { name }: Task): Promise<TaskRun[]> {
        return this.taskRunService.getAll(name);
    }

    @Mutation(() => Task, { description: "Runs the task in the background. Does nothing if it is already running." })
    async startTask(@Args("name", { type: () => TaskName }) name: TaskName): Promise<Task> {
        await this.taskService.start(name, { isManual: true });
        return this.taskService.get(name);
    }

    @Mutation(() => Task, { description: "Keeps what the task has done so far. Does nothing if it is not running." })
    stopTask(@Args("name", { type: () => TaskName }) name: TaskName): Promise<Task> {
        this.taskService.stop(name);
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
