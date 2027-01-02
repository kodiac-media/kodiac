import { BaseEntity, Entity, Enum, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { Field, Int, ObjectType } from "@nestjs/graphql";

import type { StoredTaskLogEntry } from "../task-log";
import { TaskFrequency, TaskName, TaskStatus } from "./task.enums";
import { TaskLogEntry } from "./task-run.entity";

@Entity()
@ObjectType()
export class Task extends BaseEntity {
    @PrimaryKey({ columnType: "text" })
    @Field(() => TaskName)
    name: TaskName;

    // The settings of the other frequencies are kept, so that they are still there after switching back
    @Enum({ items: () => TaskFrequency })
    @Field(() => TaskFrequency)
    frequency: TaskFrequency;

    @Property({ columnType: "integer" })
    @Field(() => Int, { description: "For `interval`" })
    intervalMinutes: number;

    @Property({ columnType: "text" })
    @Field({ description: "For `daily` and `weekly`, for example 04:00" })
    time: string;

    @Property({ columnType: "integer" })
    @Field(() => Int, { description: "For `weekly`, from 1 for Monday to 7 for Sunday" })
    weekday: number;

    @Enum({ items: () => TaskStatus })
    @Field(() => TaskStatus)
    status: TaskStatus = TaskStatus.neverRun;

    @Property({ type: "json", nullable: true })
    @Field(() => TaskLogEntry, { nullable: true, description: "Only set if the status is `skipped`" })
    skipReason?: StoredTaskLogEntry | null;

    @Property({ columnType: "timestamp with time zone", nullable: true })
    @Field(() => Date, { nullable: true, description: "Start of the current or last run" })
    startedAt?: Date | null;

    @Property({ columnType: "timestamp with time zone", nullable: true })
    @Field(() => Date, { nullable: true, description: "`null` if the task is off" })
    nextRunAt?: Date | null;
}
