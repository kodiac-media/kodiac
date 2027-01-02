import { gql } from "@apollo/client";
import { Tooltip } from "@dextinity/admin";
import { Chip, type ChipProps } from "@mui/material";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTaskName, GQLTaskStatus } from "@src/graphql.generated";
import type { ReactNode } from "react";
import { defineMessage, FormattedMessage, type IntlShape, useIntl } from "react-intl";

import { getTaskLogText } from "../taskLogText";
import { TaskFailureReason } from "./TaskName";
import type { GQLTaskSkipReasonFragment } from "./TaskStatusChip.generated";

export const taskSkipReasonFragment = gql`
    fragment TaskSkipReason on TaskLogEntry {
        level
        code
        values
    }
`;

const { Component: TaskStatus } = createTranslatableEnum<GQLTaskStatus>({
    neverRun: defineMessage({ id: "tasks.taskStatus.neverRun", defaultMessage: "Not run yet" }),
    running: defineMessage({ id: "tasks.taskStatus.running", defaultMessage: "Running" }),
    succeeded: defineMessage({ id: "tasks.taskStatus.succeeded", defaultMessage: "Successful" }),
    skipped: defineMessage({ id: "tasks.taskStatus.skipped", defaultMessage: "Skipped" }),
    failed: defineMessage({ id: "tasks.taskStatus.failed", defaultMessage: "Failed" }),
    stopped: defineMessage({ id: "tasks.taskStatus.stopped", defaultMessage: "Stopped" }),
    interrupted: defineMessage({ id: "tasks.taskStatus.interrupted", defaultMessage: "Interrupted" }),
});

const colors: Record<GQLTaskStatus, ChipProps["color"]> = {
    neverRun: "default",
    running: "primary",
    succeeded: "success",
    skipped: "default",
    failed: "error",
    stopped: "default",
    interrupted: "warning",
};

interface TaskStatusChipProps {
    name: GQLTaskName;
    status: GQLTaskStatus;
    skipReason?: GQLTaskSkipReasonFragment | null;
    isStopping?: boolean;
    problemCount?: number;
}

export function TaskStatusChip({ name, status, skipReason, isStopping = false, problemCount = 0 }: TaskStatusChipProps) {
    const intl = useIntl();
    if (status === "running" && isStopping) {
        return <Chip color="warning" label={<FormattedMessage id="tasks.taskStatus.stopping" defaultMessage="Stopping" />} />;
    }
    if (status === "succeeded" && problemCount > 0) {
        return (
            <Chip
                color="warning"
                label={
                    <FormattedMessage
                        id="tasks.taskStatus.problems"
                        defaultMessage="{count, plural, one {# problem} other {# problems}}"
                        values={{ count: problemCount }}
                    />
                }
            />
        );
    }

    const needsAttention = status === "skipped" && skipReason?.level !== "info";
    const chip = <Chip color={needsAttention ? "warning" : colors[status]} label={<TaskStatus value={status} />} />;
    const reason = getReason(intl, name, status, skipReason);
    return reason ? <Tooltip title={reason}>{chip}</Tooltip> : chip;
}

function getReason(intl: IntlShape, name: GQLTaskName, status: GQLTaskStatus, skipReason?: GQLTaskSkipReasonFragment | null): ReactNode {
    switch (status) {
        case "skipped":
            return skipReason && getTaskLogText(intl, skipReason);
        case "failed":
            return <TaskFailureReason value={name} />;
        case "interrupted":
            return <FormattedMessage id="tasks.taskStatus.interrupted.reason" defaultMessage="Kodiac was restarted during the last run." />;
        default:
            return undefined;
    }
}
