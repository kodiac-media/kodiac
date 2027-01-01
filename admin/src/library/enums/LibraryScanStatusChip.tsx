import { Tooltip } from "@dextinity/admin";
import { Chip, type ChipProps } from "@mui/material";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLLibraryScanError, GQLLibraryScanStatus } from "@src/graphql.generated";
import { defineMessage, FormattedMessage } from "react-intl";

import { LibraryScanProgress } from "./LibraryScanProgress";
import type { GQLLibraryScanStateFragment } from "./LibraryScanProgress.generated";

const { Component: LibraryScanStatus } = createTranslatableEnum<GQLLibraryScanStatus>({
    idle: defineMessage({ id: "library.libraryScanStatus.idle", defaultMessage: "Ready" }),
    running: defineMessage({ id: "library.libraryScanStatus.running", defaultMessage: "Scanning" }),
    failed: defineMessage({ id: "library.libraryScanStatus.failed", defaultMessage: "Failed" }),
});

export const { Component: LibraryScanError, messageDescriptorMap: libraryScanErrorMessages } = createTranslatableEnum<GQLLibraryScanError>({
    mediaServiceUnavailable: defineMessage({
        id: "library.libraryScanError.mediaServiceUnavailable",
        defaultMessage: "The media service did not respond.",
    }),
    folderNotFound: defineMessage({ id: "library.libraryScanError.folderNotFound", defaultMessage: "A folder does not exist." }),
    folderEmpty: defineMessage({
        id: "library.libraryScanError.folderEmpty",
        defaultMessage: "A folder is empty, possibly because the disk is not mounted. All media have been kept.",
    }),
    interrupted: defineMessage({ id: "library.libraryScanError.interrupted", defaultMessage: "Kodiac was restarted during the scan." }),
    unknown: defineMessage({ id: "library.libraryScanError.unknown", defaultMessage: "Unknown error. The log of the API contains details." }),
});

const colors: Record<GQLLibraryScanStatus, ChipProps["color"]> = {
    idle: "success",
    running: "primary",
    failed: "error",
};

interface LibraryScanStatusChipProps {
    status: GQLLibraryScanStatus;
    error?: GQLLibraryScanError | null;
    progress: GQLLibraryScanStateFragment["scanProgress"];
    problemCount: number;
}

export function LibraryScanStatusChip({ status, error, progress, problemCount }: LibraryScanStatusChipProps) {
    if (status === "idle" && problemCount > 0) {
        return <Chip color="warning" label={<LibraryProblemCount count={problemCount} />} />;
    }

    if (status === "running") {
        return <Chip color={progress?.isStopping ? "warning" : colors.running} label={<LibraryScanProgress progress={progress} />} />;
    }

    const chip = <Chip color={colors[status]} label={<LibraryScanStatus value={status} />} />;
    return error ? <Tooltip title={<LibraryScanError value={error} />}>{chip}</Tooltip> : chip;
}

export function LibraryProblemCount({ count }: { count: number }) {
    return (
        <FormattedMessage
            id="library.libraryScanStatus.problemFiles"
            defaultMessage="{count, plural, one {# file not processed} other {# files not processed}}"
            values={{ count }}
        />
    );
}
