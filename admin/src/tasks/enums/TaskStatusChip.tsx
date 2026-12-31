import { Tooltip } from "@dextinity/admin";
import { Chip, type ChipProps } from "@mui/material";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTaskName, GQLTaskStatus } from "@src/graphql.generated";
import type { ReactNode } from "react";
import { defineMessage, FormattedMessage } from "react-intl";

import { TaskFailureReason } from "./TaskName";

const { Component: TaskStatus } = createTranslatableEnum<GQLTaskStatus>({
    neverRun: defineMessage({ id: "tasks.taskStatus.neverRun", defaultMessage: "Not run yet" }),
    running: defineMessage({ id: "tasks.taskStatus.running", defaultMessage: "Running" }),
    succeeded: defineMessage({ id: "tasks.taskStatus.succeeded", defaultMessage: "Successful" }),
    failed: defineMessage({ id: "tasks.taskStatus.failed", defaultMessage: "Failed" }),
    interrupted: defineMessage({ id: "tasks.taskStatus.interrupted", defaultMessage: "Interrupted" }),
});

const colors: Record<GQLTaskStatus, ChipProps["color"]> = {
    neverRun: "default",
    running: "primary",
    succeeded: "success",
    failed: "error",
    interrupted: "warning",
};

export function TaskStatusChip({ name, status }: { name: GQLTaskName; status: GQLTaskStatus }) {
    const chip = <Chip color={colors[status]} label={<TaskStatus value={status} />} />;
    const reason = getReason(name, status);
    return reason ? <Tooltip title={reason}>{chip}</Tooltip> : chip;
}

function getReason(name: GQLTaskName, status: GQLTaskStatus): ReactNode {
    switch (status) {
        case "failed":
            return <TaskFailureReason value={name} />;
        case "interrupted":
            return <FormattedMessage id="tasks.taskStatus.interrupted.reason" defaultMessage="Kodiac was restarted during the last run." />;
        default:
            return undefined;
    }
}
