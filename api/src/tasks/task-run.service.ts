import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";

import { type TaskName, TaskStatus } from "./entities/task.enums";
import { TaskRun } from "./entities/task-run.entity";
import { type StoredTaskLogEntry, TaskLog, type TaskRunContext } from "./task-log";

const SAVE_LOG_INTERVAL_MS = 2_000;
const SAVED_RUNS_PER_TASK = 100;

interface TaskRunOptions {
    task: TaskName;
    isManual: boolean;
    startedAt?: Date;
    /** Name of the library if only this one is scanned */
    libraryName?: string;
    controller: AbortController;
    /** Throws if the task fails or is stopped */
    run: (context: TaskRunContext) => Promise<void>;
}

interface TaskRunResult {
    status: TaskStatus;
    skipReason: StoredTaskLogEntry | null;
}

@Injectable()
export class TaskRunService {
    private readonly logger = new Logger(TaskRunService.name);

    constructor(private readonly entityManager: EntityManager) {}

    /** The latest runs first, without their entries */
    async getAll(task: TaskName): Promise<TaskRun[]> {
        return this.entityManager.fork().find(TaskRun, { task }, { orderBy: { startedAt: "desc" }, limit: SAVED_RUNS_PER_TASK });
    }

    async get(id: string): Promise<TaskRun> {
        return this.entityManager.fork().findOneOrFail(TaskRun, id, { populate: ["entries"] });
    }

    async markInterrupted(): Promise<void> {
        await this.entityManager.fork().nativeUpdate(TaskRun, { status: TaskStatus.running }, { status: TaskStatus.interrupted });
    }

    /** Saves the log and the result of the run. Only throws if they cannot be saved. */
    async execute({ task, isManual, startedAt = new Date(), libraryName, controller, run }: TaskRunOptions): Promise<TaskRunResult> {
        const em = this.entityManager.fork();
        const log = new TaskLog();
        const { id } = await this.add({ task, isManual, startedAt, libraryName });
        const saveLog = (changes: Partial<TaskRunResult> & { finishedAt?: Date } = {}) => {
            const { entries, omittedEntryCount, problemCount } = log;
            return em.nativeUpdate(TaskRun, { id }, { entries, omittedEntryCount, problemCount, ...changes });
        };
        const saveTimer = setInterval(() => {
            saveLog().catch((error) => this.logger.error(`Cannot save the log of the task ${task}`, error));
        }, SAVE_LOG_INTERVAL_MS);

        let status: TaskStatus;
        try {
            await run({ log: log.write, skip: log.skip, signal: controller.signal, runId: id });
            status = log.skipReason ? TaskStatus.skipped : TaskStatus.succeeded;
        } catch (error) {
            if (controller.signal.aborted) {
                status = TaskStatus.stopped;
                log.write("stopped", {});
            } else {
                this.logger.error(`The task ${task} failed`, error);
                status = TaskStatus.failed;
                // The log already contains the reason if the task knows it
                if (log.problemCount === 0) {
                    log.write("unexpectedError", { error: error instanceof Error ? error.message : String(error) });
                }
            }
        } finally {
            clearInterval(saveTimer);
        }
        const result = { status, skipReason: status === TaskStatus.skipped ? log.skipReason : null };
        await saveLog({ ...result, finishedAt: new Date() });
        return result;
    }

    private async add(values: Pick<TaskRun, "task" | "isManual" | "startedAt" | "libraryName">): Promise<TaskRun> {
        const em = this.entityManager.fork();
        const run = em.create(TaskRun, { ...values, status: TaskStatus.running, entries: [], omittedEntryCount: 0, problemCount: 0 });
        await em.flush();

        const oldRuns = await em.find(
            TaskRun,
            { task: values.task },
            { fields: ["id"], orderBy: { startedAt: "desc" }, offset: SAVED_RUNS_PER_TASK },
        );
        await em.nativeDelete(TaskRun, { id: { $in: oldRuns.map(({ id }) => id) } });
        return run;
    }
}
