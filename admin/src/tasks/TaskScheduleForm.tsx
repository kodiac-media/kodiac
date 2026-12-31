import { gql, useMutation } from "@apollo/client";
import { FieldSet, FinalForm, SelectField, TimePickerField } from "@dextinity/admin";
import { InfoTooltip } from "@src/common/InfoTooltip";
import isEqual from "lodash.isequal";
import { useMemo } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { taskFrequencyOptions } from "./enums/TaskFrequency";
import { TaskDescription } from "./enums/TaskName";
import { taskFragment } from "./taskFragment";
import type { GQLTaskItemFragment } from "./taskFragment.generated";
import { browserTimeZone, getWeekdayName, TaskInterval } from "./TaskSchedule";
import type { GQLUpdateTaskScheduleMutation, GQLUpdateTaskScheduleMutationVariables } from "./TaskScheduleForm.generated";

const updateTaskScheduleMutation = gql`
    mutation UpdateTaskSchedule($name: TaskName!, $input: TaskScheduleInput!) {
        updateTaskSchedule(name: $name, input: $input) {
            ...TaskItem
        }
    }
    ${taskFragment}
`;

const intervalOptions = [15, 30, 60, 120, 180, 360, 720].map((minutes) => ({ value: minutes, label: <TaskInterval minutes={minutes} /> }));
const weekdays = [1, 2, 3, 4, 5, 6, 7];

type FormValues = Pick<GQLTaskItemFragment, "frequency" | "intervalMinutes" | "time" | "weekday">;

export function TaskScheduleForm({ task }: { task: GQLTaskItemFragment }) {
    const intl = useIntl();
    const { name, frequency, intervalMinutes, time, weekday } = task;
    const [updateSchedule] = useMutation<GQLUpdateTaskScheduleMutation, GQLUpdateTaskScheduleMutationVariables>(updateTaskScheduleMutation);

    // The page loads the task again and again, which must not reset the form
    const initialValues = useMemo<FormValues>(() => ({ frequency, intervalMinutes, time, weekday }), [frequency, intervalMinutes, time, weekday]);

    const handleSubmit = async (values: FormValues) => {
        await updateSchedule({ variables: { name, input: { ...values, timeZone: browserTimeZone } } });
    };

    return (
        <FinalForm<FormValues>
            onSubmit={handleSubmit}
            mode="edit"
            initialValues={initialValues}
            initialValuesEqual={isEqual}
            subscription={{ values: true }}
        >
            {({ values }) => (
                <FieldSet
                    collapsible
                    title={
                        <>
                            <FormattedMessage id="tasks.schedule" defaultMessage="Schedule" />
                            <InfoTooltip>
                                <TaskDescription value={name} />
                            </InfoTooltip>
                        </>
                    }
                >
                    <SelectField
                        required
                        fullWidth
                        variant="horizontal"
                        name="frequency"
                        label={<FormattedMessage id="tasks.frequency" defaultMessage="Frequency" />}
                        options={taskFrequencyOptions}
                    />
                    {values.frequency === "interval" && (
                        <SelectField
                            required
                            fullWidth
                            variant="horizontal"
                            name="intervalMinutes"
                            label={<FormattedMessage id="tasks.interval" defaultMessage="Interval" />}
                            options={intervalOptions}
                        />
                    )}
                    {values.frequency === "weekly" && (
                        <SelectField
                            required
                            fullWidth
                            variant="horizontal"
                            name="weekday"
                            label={<FormattedMessage id="tasks.weekday" defaultMessage="Weekday" />}
                            options={weekdays.map((value) => ({ value, label: getWeekdayName(intl, value) }))}
                        />
                    )}
                    {(values.frequency === "daily" || values.frequency === "weekly") && (
                        <TimePickerField
                            required
                            fullWidth
                            variant="horizontal"
                            name="time"
                            label={<FormattedMessage id="tasks.time" defaultMessage="Time" />}
                            helperText={
                                <FormattedMessage
                                    id="tasks.time.helperText"
                                    defaultMessage="Time zone: {timeZone}"
                                    values={{ timeZone: browserTimeZone }}
                                />
                            }
                        />
                    )}
                </FieldSet>
            )}
        </FinalForm>
    );
}
