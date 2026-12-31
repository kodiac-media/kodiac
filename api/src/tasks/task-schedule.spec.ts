import { describe, expect, it } from "vitest";

import { TaskFrequency } from "./entities/task.enums";
import { getNextRun, INTERVALS_IN_MINUTES, type TaskSchedule } from "./task-schedule";

const schedule: TaskSchedule = {
    frequency: TaskFrequency.daily,
    intervalMinutes: 60,
    time: "04:30",
    weekday: 7,
    timeZone: "Europe/Vienna",
};

// Thursday, 13:10 in Vienna
const now = new Date("2026-12-31T12:10:00Z");

function getNext(changes: Partial<TaskSchedule>, from = now): string | undefined {
    return getNextRun({ ...schedule, ...changes }, from)?.toISOString();
}

describe("getNextRun", () => {
    it("returns nothing if the task is off", () => {
        expect(getNextRun({ ...schedule, frequency: TaskFrequency.off }, now)).toBeNull();
    });

    it("supports intervals", () => {
        const frequency = TaskFrequency.interval;
        expect(getNext({ frequency, intervalMinutes: 15 })).toBe("2026-12-31T12:15:00.000Z");
        expect(getNext({ frequency, intervalMinutes: 60 })).toBe("2026-12-31T13:00:00.000Z");
        expect(getNext({ frequency, intervalMinutes: 360 })).toBe("2026-12-31T17:00:00.000Z");
        for (const intervalMinutes of INTERVALS_IN_MINUTES) {
            expect(getNext({ frequency, intervalMinutes })).toBeDefined();
        }
    });

    it("uses the time zone", () => {
        expect(getNext({})).toBe("2027-01-01T03:30:00.000Z");
        expect(getNext({ timeZone: "UTC" })).toBe("2027-01-01T04:30:00.000Z");
        expect(getNext({}, new Date("2026-07-01T12:00:00Z"))).toBe("2026-07-02T02:30:00.000Z");
    });

    it("supports weekdays", () => {
        expect(getNext({ frequency: TaskFrequency.weekly })).toBe("2027-01-03T03:30:00.000Z");
        expect(getNext({ frequency: TaskFrequency.weekly, weekday: 1 })).toBe("2027-01-04T03:30:00.000Z");
    });
});
