import { BaseEntity, Entity, Enum, Index, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { Field, ID, Int, ObjectType } from "@nestjs/graphql";
import { randomUUID } from "crypto";
import { GraphQLJSONObject } from "graphql-scalars";

import { type StoredTaskLogEntry, TaskLogCode, TaskLogLevel } from "../task-log";
import { TaskName, TaskStatus } from "./task.enums";

@ObjectType()
export class TaskLogEntry {
    @Field()
    createdAt: string;

    @Field(() => TaskLogLevel)
    level: TaskLogLevel;

    @Field(() => TaskLogCode)
    code: TaskLogCode;

    @Field(() => GraphQLJSONObject, { description: "Values for the text of the code" })
    values: Record<string, string | number>;
}

@Entity()
@ObjectType()
@Index({ properties: ["task", "startedAt"] })
export class TaskRun extends BaseEntity {
    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = randomUUID();

    @Property({ columnType: "text" })
    @Field(() => TaskName)
    task: TaskName;

    @Property({ columnType: "boolean" })
    @Field({ description: "Started by a user instead of the schedule" })
    isManual: boolean;

    @Property({ columnType: "text", nullable: true })
    @Field(() => String, { nullable: true, description: "Name of the library if only this one was scanned" })
    libraryName?: string | null;

    @Enum({ items: () => TaskStatus })
    @Field(() => TaskStatus)
    status: TaskStatus = TaskStatus.running;

    @Property({ type: "json", nullable: true })
    @Field(() => TaskLogEntry, { nullable: true, description: "Only set if the status is `skipped`" })
    skipReason?: StoredTaskLogEntry | null;

    @Property({ columnType: "timestamp with time zone" })
    @Field()
    startedAt: Date = new Date();

    @Property({ columnType: "timestamp with time zone", nullable: true })
    @Field(() => Date, { nullable: true })
    finishedAt?: Date | null;

    @Property({ columnType: "integer" })
    @Field(() => Int, { description: "Number of warnings and errors" })
    problemCount: number = 0;

    @Property({ type: "json", lazy: true })
    @Field(() => [TaskLogEntry])
    entries: StoredTaskLogEntry[] = [];

    @Property({ columnType: "integer" })
    @Field(() => Int, { description: "Number of entries that were not saved, because there were too many" })
    omittedEntryCount: number = 0;
}
