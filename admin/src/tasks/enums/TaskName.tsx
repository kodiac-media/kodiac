import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLTaskName } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { Component: TaskName } = createTranslatableEnum<GQLTaskName>({
    scanLibraries: defineMessage({ id: "tasks.taskName.scanLibraries", defaultMessage: "Scan libraries" }),
    updateRatings: defineMessage({ id: "tasks.taskName.updateRatings", defaultMessage: "Update ratings" }),
    deleteUnusedImages: defineMessage({ id: "tasks.taskName.deleteUnusedImages", defaultMessage: "Delete unused images" }),
    updateAnimeList: defineMessage({ id: "tasks.taskName.updateAnimeList", defaultMessage: "Update anime list" }),
});

export const { Component: TaskDescription } = createTranslatableEnum<GQLTaskName>({
    scanLibraries: defineMessage({
        id: "tasks.taskDescription.scanLibraries",
        defaultMessage: "Finds new, changed and removed files in all libraries.",
    }),
    updateRatings: defineMessage({
        id: "tasks.taskDescription.updateRatings",
        defaultMessage: "Loads the ratings of IMDb, Rotten Tomatoes and others from MDBList, new titles first.",
    }),
    deleteUnusedImages: defineMessage({
        id: "tasks.taskDescription.deleteUnusedImages",
        defaultMessage: "Deletes stored posters and backgrounds that no title uses anymore.",
    }),
    updateAnimeList: defineMessage({
        id: "tasks.taskDescription.updateAnimeList",
        defaultMessage: "Loads the names of all anime from AniDB, at most once a day. Scans use them to recognize anime in any language.",
    }),
});

export const { Component: TaskFailureReason } = createTranslatableEnum<GQLTaskName>({
    scanLibraries: defineMessage({
        id: "tasks.taskFailureReason.scanLibraries",
        defaultMessage: "At least one library could not be scanned. The log of the run contains the reason.",
    }),
    updateRatings: defineMessage({
        id: "tasks.taskFailureReason.updateRatings",
        defaultMessage: "The ratings could not be loaded. The log of the run contains the reason.",
    }),
    deleteUnusedImages: defineMessage({
        id: "tasks.taskFailureReason.deleteUnusedImages",
        defaultMessage: "The log of the run contains the reason.",
    }),
    updateAnimeList: defineMessage({
        id: "tasks.taskFailureReason.updateAnimeList",
        defaultMessage: "The list could not be loaded, so the previous one stays in use. The log of the run contains the reason.",
    }),
});
