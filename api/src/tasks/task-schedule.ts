import { CronExpressionParser } from "cron-parser";

import { TaskFrequency } from "./entities/task.enums";

// Divisors of an hour or a day, so that the runs are evenly distributed
export const INTERVALS_IN_MINUTES = [15, 30, 60, 120, 180, 360, 720];

export interface TaskSchedule {
    frequency: TaskFrequency;
    intervalMinutes: number;
    time: string;
    weekday: number;
    timeZone: string;
}

export function getNextRun(schedule: TaskSchedule, now: Date): Date | null {
    const expression = getCronExpression(schedule);
    return expression ? CronExpressionParser.parse(expression, { currentDate: now, tz: schedule.timeZone }).next().toDate() : null;
}

function getCronExpression({ frequency, intervalMinutes, time, weekday }: TaskSchedule): string | null {
    const [hour, minute] = time.split(":").map(Number);
    switch (frequency) {
        case TaskFrequency.off:
            return null;
        case TaskFrequency.interval:
            return intervalMinutes < 60 ? `*/${intervalMinutes} * * * *` : `0 */${intervalMinutes / 60} * * *`;
        case TaskFrequency.daily:
            return `${minute} ${hour} * * *`;
        case TaskFrequency.weekly:
            return `${minute} ${hour} * * ${weekday}`;
    }
}
