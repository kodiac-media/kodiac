import { Tooltip } from "@dextinity/admin";
import { FormattedDate, FormattedRelativeTime } from "react-intl";

const units = [
    { unit: "day", seconds: 24 * 60 * 60 },
    { unit: "hour", seconds: 60 * 60 },
    { unit: "minute", seconds: 60 },
] as const;

/** For example "2 hours ago", with the exact time in the tooltip */
export function RelativeTime({ value }: { value: string }) {
    const passedSeconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
    const { unit, seconds } = units.find((unit) => passedSeconds >= unit.seconds) ?? units[units.length - 1];

    return (
        <Tooltip title={<FormattedDate value={value} dateStyle="medium" timeStyle="short" />}>
            <time dateTime={value}>
                <FormattedRelativeTime value={-Math.floor(passedSeconds / seconds)} unit={unit} numeric="auto" />
            </time>
        </Tooltip>
    );
}
