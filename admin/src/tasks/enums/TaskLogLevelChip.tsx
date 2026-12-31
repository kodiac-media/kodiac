import { Chip, type ChipProps } from "@mui/material";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTaskLogLevel } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

const { Component: TaskLogLevel, messageDescriptorMap } = createTranslatableEnum<GQLTaskLogLevel>({
    info: defineMessage({ id: "tasks.taskLogLevel.info", defaultMessage: "Info" }),
    warning: defineMessage({ id: "tasks.taskLogLevel.warning", defaultMessage: "Warning" }),
    error: defineMessage({ id: "tasks.taskLogLevel.error", defaultMessage: "Error" }),
});

export const taskLogLevelMessages = messageDescriptorMap;

const colors: Record<GQLTaskLogLevel, ChipProps["color"]> = {
    info: "default",
    warning: "warning",
    error: "error",
};

export function TaskLogLevelChip({ level }: { level: GQLTaskLogLevel }) {
    return <Chip color={colors[level]} label={<TaskLogLevel value={level} />} />;
}
