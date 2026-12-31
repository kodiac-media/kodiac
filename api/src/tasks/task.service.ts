import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable, Logger, OnApplicationShutdown } from "@nestjs/common";
import { LibraryScanService } from "@src/library/scan/library-scan.service";
import { TitleImageStorageService } from "@src/library/title-image-storage.service";

import { Task } from "./entities/task.entity";
import { TaskFrequency, TaskName, TaskStatus } from "./entities/task.enums";
import { getNextRun, type TaskSchedule } from "./task-schedule";

const CHECK_INTERVAL_MS = 15_000;

const defaultSchedule: TaskSchedule = {
    frequency: TaskFrequency.daily,
    intervalMinutes: 60,
    time: "04:00",
    weekday: 1,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

interface TaskDefinition {
    defaultFrequency: TaskFrequency;
    /** Throws if the task fails */
    run: () => Promise<void>;
}

@Injectable()
export class TaskService implements OnApplicationShutdown {
    private readonly logger = new Logger(TaskService.name);
    private readonly definitions: Record<TaskName, TaskDefinition>;
    private timer?: NodeJS.Timeout;

    constructor(
        private readonly entityManager: EntityManager,
        private readonly libraryScanService: LibraryScanService,
        titleImageStorageService: TitleImageStorageService,
    ) {
        this.definitions = {
            [TaskName.scanLibraries]: { defaultFrequency: TaskFrequency.interval, run: () => libraryScanService.scanAll() },
            [TaskName.deleteUnusedImages]: { defaultFrequency: TaskFrequency.daily, run: () => titleImageStorageService.removeUnused() },
        };
    }

    /** Only for the server. Console commands use the same modules, but must not run tasks. */
    async startScheduler(): Promise<void> {
        await this.libraryScanService.markInterruptedScans();
        const em = this.entityManager.fork();
        await em.nativeUpdate(Task, { status: TaskStatus.running }, { status: TaskStatus.interrupted });
        await this.addMissingTasks();

        // Tasks that were due while the server was off run once
        await this.startDueTasks();
        this.timer = setInterval(() => {
            this.startDueTasks().catch((error) => this.logger.error("Cannot start the tasks", error));
        }, CHECK_INTERVAL_MS);
    }

    onApplicationShutdown(): void {
        clearInterval(this.timer);
    }

    async getAll(): Promise<Task[]> {
        const tasks = await this.entityManager.fork().findAll(Task);
        // Skips tasks of other versions of Kodiac
        return Object.values(TaskName).flatMap((name) => tasks.find((task) => task.name === name) ?? []);
    }

    async get(name: TaskName): Promise<Task> {
        return this.entityManager.fork().findOneOrFail(Task, { name });
    }

    /** Runs the task in the background. Does nothing if it is already running. */
    async start(name: TaskName): Promise<void> {
        const startedTasks = await this.entityManager
            .fork()
            .nativeUpdate(Task, { name, status: { $ne: TaskStatus.running } }, { status: TaskStatus.running, startedAt: new Date() });
        if (startedTasks > 0) {
            this.run(name).catch((error) => this.logger.error(`Cannot save the result of the task ${name}`, error));
        }
    }

    async updateSchedule(name: TaskName, schedule: TaskSchedule): Promise<void> {
        await this.entityManager.fork().nativeUpdate(Task, { name }, { ...schedule, nextRunAt: getNextRun(schedule, new Date()) });
    }

    private async addMissingTasks(): Promise<void> {
        const em = this.entityManager.fork();
        const existing = new Set((await em.findAll(Task)).map(({ name }) => name));
        for (const name of Object.values(TaskName).filter((name) => !existing.has(name))) {
            const schedule = { ...defaultSchedule, frequency: this.definitions[name].defaultFrequency };
            em.create(Task, { name, ...schedule, status: TaskStatus.neverRun, nextRunAt: getNextRun(schedule, new Date()) });
        }
        await em.flush();
    }

    private async startDueTasks(): Promise<void> {
        const now = new Date();
        const em = this.entityManager.fork();
        for (const task of await em.find(Task, { name: { $in: Object.values(TaskName) }, nextRunAt: { $lte: now } })) {
            // Checks the time again, because the schedule can be changed in the meantime
            const isStillDue = { name: task.name, nextRunAt: { $lte: now } };
            if ((await em.nativeUpdate(Task, isStillDue, { nextRunAt: getNextRun(task, now) })) > 0) {
                await this.start(task.name);
            }
        }
    }

    private async run(name: TaskName): Promise<void> {
        let status = TaskStatus.succeeded;
        try {
            await this.definitions[name].run();
        } catch (error) {
            this.logger.error(`The task ${name} failed`, error);
            status = TaskStatus.failed;
        }
        await this.entityManager.fork().nativeUpdate(Task, { name }, { status });
    }
}
