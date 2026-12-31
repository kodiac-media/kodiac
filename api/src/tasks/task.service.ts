import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable, Logger, OnApplicationShutdown } from "@nestjs/common";
import { LibraryScanService } from "@src/library/scan/library-scan.service";
import { TitleImageStorageService } from "@src/library/title-image-storage.service";
import { SettingsService } from "@src/settings/settings.service";

import { Task } from "./entities/task.entity";
import { TaskFrequency, TaskName, TaskStatus } from "./entities/task.enums";
import { TaskRun } from "./entities/task-run.entity";
import { TaskLog, type TaskRunContext } from "./task-log";
import { getNextRun, type TaskSchedule } from "./task-schedule";

const CHECK_INTERVAL_MS = 15_000;
const SAVE_LOG_INTERVAL_MS = 2_000;
const SAVED_RUNS_PER_TASK = 100;

const defaultSchedule: TaskSchedule = {
    frequency: TaskFrequency.daily,
    intervalMinutes: 60,
    time: "04:00",
    weekday: 1,
};

interface TaskDefinition {
    defaultFrequency: TaskFrequency;
    /** Throws if the task fails or is stopped */
    run: (context: TaskRunContext) => Promise<void>;
}

@Injectable()
export class TaskService implements OnApplicationShutdown {
    private readonly logger = new Logger(TaskService.name);
    private readonly definitions: Record<TaskName, TaskDefinition>;
    private readonly controllers = new Map<TaskName, AbortController>();
    private timer?: NodeJS.Timeout;

    constructor(
        private readonly entityManager: EntityManager,
        private readonly libraryScanService: LibraryScanService,
        private readonly settingsService: SettingsService,
        titleImageStorageService: TitleImageStorageService,
    ) {
        this.definitions = {
            [TaskName.scanLibraries]: { defaultFrequency: TaskFrequency.interval, run: (context) => libraryScanService.scanAll(context) },
            [TaskName.deleteUnusedImages]: {
                defaultFrequency: TaskFrequency.daily,
                run: (context) => titleImageStorageService.removeUnused(context),
            },
        };
    }

    /** Only for the server. Console commands use the same modules, but must not run tasks. */
    async startScheduler(): Promise<void> {
        await this.libraryScanService.markInterruptedScans();
        const em = this.entityManager.fork();
        await em.nativeUpdate(Task, { status: TaskStatus.running }, { status: TaskStatus.interrupted });
        await em.nativeUpdate(TaskRun, { status: TaskStatus.running }, { status: TaskStatus.interrupted });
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

    /** The latest runs first, without their entries */
    async getRuns(name: TaskName): Promise<TaskRun[]> {
        return this.entityManager.fork().find(TaskRun, { task: name }, { orderBy: { startedAt: "desc" }, limit: SAVED_RUNS_PER_TASK });
    }

    async getRun(id: string): Promise<TaskRun> {
        return this.entityManager.fork().findOneOrFail(TaskRun, id, { populate: ["entries"] });
    }

    /** Runs the task in the background. Does nothing if it is already running. */
    async start(name: TaskName, { isManual }: { isManual: boolean }): Promise<void> {
        const startedAt = new Date();
        const startedTasks = await this.entityManager
            .fork()
            .nativeUpdate(Task, { name, status: { $ne: TaskStatus.running } }, { status: TaskStatus.running, startedAt });
        if (startedTasks > 0) {
            this.run(name, isManual, startedAt).catch((error) => this.logger.error(`Cannot save the result of the task ${name}`, error));
        }
    }

    /** The task ends as soon as it has finished its current step. What it has done so far is kept. */
    stop(name: TaskName): void {
        this.controllers.get(name)?.abort();
    }

    isStopping(name: TaskName): boolean {
        return this.controllers.get(name)?.signal.aborted ?? false;
    }

    async updateSchedule(name: TaskName, schedule: TaskSchedule): Promise<void> {
        const { timeZone } = await this.settingsService.get();
        await this.entityManager.fork().nativeUpdate(Task, { name }, { ...schedule, nextRunAt: getNextRun(schedule, timeZone, new Date()) });
    }

    /** Must be called when the time zone changes */
    async updateNextRuns(): Promise<void> {
        const em = this.entityManager.fork();
        const { timeZone } = await this.settingsService.get();
        const now = new Date();
        // Tasks that are already due start first
        for (const task of await em.find(Task, { nextRunAt: { $gt: now } })) {
            task.nextRunAt = getNextRun(task, timeZone, now);
        }
        await em.flush();
    }

    private async addMissingTasks(): Promise<void> {
        const em = this.entityManager.fork();
        const { timeZone } = await this.settingsService.get();
        const existing = new Set((await em.findAll(Task)).map(({ name }) => name));
        for (const name of Object.values(TaskName).filter((name) => !existing.has(name))) {
            const schedule = { ...defaultSchedule, frequency: this.definitions[name].defaultFrequency };
            em.create(Task, { name, ...schedule, status: TaskStatus.neverRun, nextRunAt: getNextRun(schedule, timeZone, new Date()) });
        }
        await em.flush();
    }

    private async startDueTasks(): Promise<void> {
        const now = new Date();
        const em = this.entityManager.fork();
        const { timeZone } = await this.settingsService.get();
        for (const task of await em.find(Task, { name: { $in: Object.values(TaskName) }, nextRunAt: { $lte: now } })) {
            // Checks the time again, because the schedule can be changed in the meantime
            const isStillDue = { name: task.name, nextRunAt: { $lte: now } };
            if ((await em.nativeUpdate(Task, isStillDue, { nextRunAt: getNextRun(task, timeZone, now) })) > 0) {
                await this.start(task.name, { isManual: false });
            }
        }
    }

    private async run(name: TaskName, isManual: boolean, startedAt: Date): Promise<void> {
        const em = this.entityManager.fork();
        const log = new TaskLog();
        const controller = new AbortController();
        this.controllers.set(name, controller);
        let status = TaskStatus.succeeded;
        let saveTimer: NodeJS.Timeout | undefined;
        try {
            const { id } = await this.addRun(name, isManual, startedAt);
            const saveLog = (changes: { status?: TaskStatus; finishedAt?: Date } = {}) => {
                const { entries, omittedEntryCount, problemCount } = log;
                return em.nativeUpdate(TaskRun, { id }, { entries, omittedEntryCount, problemCount, ...changes });
            };
            saveTimer = setInterval(() => {
                saveLog().catch((error) => this.logger.error(`Cannot save the log of the task ${name}`, error));
            }, SAVE_LOG_INTERVAL_MS);

            try {
                await this.definitions[name].run({ log: log.write, signal: controller.signal });
            } catch (error) {
                if (controller.signal.aborted) {
                    status = TaskStatus.stopped;
                    log.write("stopped", {});
                } else {
                    this.logger.error(`The task ${name} failed`, error);
                    status = TaskStatus.failed;
                }
                // The log already contains the reason if the task knows it
                if (status === TaskStatus.failed && log.problemCount === 0) {
                    log.write("unexpectedError", { error: error instanceof Error ? error.message : String(error) });
                }
            }
            clearInterval(saveTimer);
            await saveLog({ status, finishedAt: new Date() });
        } catch (error) {
            status = TaskStatus.failed;
            throw error;
        } finally {
            clearInterval(saveTimer);
            // Must always happen, because the task could not be started again
            this.controllers.delete(name);
            await em.nativeUpdate(Task, { name }, { status });
        }
    }

    private async addRun(name: TaskName, isManual: boolean, startedAt: Date): Promise<TaskRun> {
        const em = this.entityManager.fork();
        const run = em.create(TaskRun, {
            task: name,
            isManual,
            startedAt,
            status: TaskStatus.running,
            entries: [],
            omittedEntryCount: 0,
            problemCount: 0,
        });
        await em.flush();

        const oldRuns = await em.find(TaskRun, { task: name }, { fields: ["id"], orderBy: { startedAt: "desc" }, offset: SAVED_RUNS_PER_TASK });
        await em.nativeDelete(TaskRun, { id: { $in: oldRuns.map(({ id }) => id) } });
        return run;
    }
}
