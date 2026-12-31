import { FormattedMessage, type IntlShape, useIntl } from "react-intl";

import type { GQLTaskItemFragment } from "./taskFragment.generated";

export const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** For example "Daily at 04:00" */
export function TaskSchedule({ task }: { task: GQLTaskItemFragment }) {
    const intl = useIntl();
    const { frequency, intervalMinutes, weekday, time, timeZone } = task;
    // The other times on the page use the time zone of the browser
    const timeWithZone = timeZone === browserTimeZone ? time : `${time} (${timeZone})`;

    switch (frequency) {
        case "off":
            return <FormattedMessage id="tasks.taskFrequency.off" defaultMessage="Only by hand" />;
        case "interval":
            return <TaskInterval minutes={intervalMinutes} />;
        case "daily":
            return <FormattedMessage id="tasks.taskSchedule.daily" defaultMessage="Daily at {time}" values={{ time: timeWithZone }} />;
        case "weekly":
            return (
                <FormattedMessage
                    id="tasks.taskSchedule.weekly"
                    defaultMessage="{weekday} at {time}"
                    values={{ weekday: getWeekdayName(intl, weekday), time: timeWithZone }}
                />
            );
    }
}

export function TaskInterval({ minutes }: { minutes: number }) {
    return minutes < 60 ? (
        <FormattedMessage id="tasks.taskInterval.minutes" defaultMessage="Every {minutes} minutes" values={{ minutes }} />
    ) : (
        <FormattedMessage
            id="tasks.taskInterval.hours"
            defaultMessage="{hours, plural, one {Every hour} other {Every # hours}}"
            values={{ hours: minutes / 60 }}
        />
    );
}

/** From 1 for Monday to 7 for Sunday */
export function getWeekdayName(intl: IntlShape, weekday: number): string {
    // January 1, 2024 was a Monday
    return intl.formatDate(new Date(Date.UTC(2024, 0, weekday)), { weekday: "long", timeZone: "UTC" });
}
