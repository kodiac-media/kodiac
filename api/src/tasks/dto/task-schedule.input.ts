import { Field, InputType, Int } from "@nestjs/graphql";
import { IsEnum, IsIn, IsInt, IsTimeZone, Matches, Max, Min } from "class-validator";

import { TaskFrequency } from "../entities/task.enums";
import { INTERVALS_IN_MINUTES, type TaskSchedule } from "../task-schedule";

@InputType()
export class TaskScheduleInput implements TaskSchedule {
    @Field(() => TaskFrequency)
    @IsEnum(TaskFrequency)
    frequency: TaskFrequency;

    @Field(() => Int, { description: "15, 30, 60, 120, 180, 360 or 720" })
    @IsIn(INTERVALS_IN_MINUTES)
    intervalMinutes: number;

    @Field()
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    time: string;

    @Field(() => Int)
    @IsInt()
    @Min(1)
    @Max(7)
    weekday: number;

    @Field()
    @IsTimeZone()
    timeZone: string;
}
