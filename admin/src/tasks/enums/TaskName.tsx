import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTaskName } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { Component: TaskName } = createTranslatableEnum<GQLTaskName>({
    scanLibraries: defineMessage({ id: "tasks.taskName.scanLibraries", defaultMessage: "Scan libraries" }),
    deleteUnusedImages: defineMessage({ id: "tasks.taskName.deleteUnusedImages", defaultMessage: "Delete unused images" }),
});

export const { Component: TaskDescription } = createTranslatableEnum<GQLTaskName>({
    scanLibraries: defineMessage({
        id: "tasks.taskDescription.scanLibraries",
        defaultMessage: "Finds new, changed and removed files in all libraries.",
    }),
    deleteUnusedImages: defineMessage({
        id: "tasks.taskDescription.deleteUnusedImages",
        defaultMessage: "Deletes stored posters and backgrounds that no title uses anymore.",
    }),
});

export const { Component: TaskFailureReason } = createTranslatableEnum<GQLTaskName>({
    scanLibraries: defineMessage({
        id: "tasks.taskFailureReason.scanLibraries",
        defaultMessage: "At least one library could not be scanned. The log of the run contains the reason.",
    }),
    deleteUnusedImages: defineMessage({
        id: "tasks.taskFailureReason.deleteUnusedImages",
        defaultMessage: "The log of the run contains the reason.",
    }),
});
