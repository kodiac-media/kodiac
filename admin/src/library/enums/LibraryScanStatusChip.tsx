import { Tooltip } from "@dextinity/admin";
import { Chip, type ChipProps } from "@mui/material";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLLibraryScanError, GQLLibraryScanStatus } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

const { Component: LibraryScanStatus } = createTranslatableEnum<GQLLibraryScanStatus>({
    idle: defineMessage({ id: "library.libraryScanStatus.idle", defaultMessage: "Ready" }),
    running: defineMessage({ id: "library.libraryScanStatus.running", defaultMessage: "Scanning" }),
    failed: defineMessage({ id: "library.libraryScanStatus.failed", defaultMessage: "Failed" }),
});

const { Component: LibraryScanError } = createTranslatableEnum<GQLLibraryScanError>({
    mediaServiceUnavailable: defineMessage({
        id: "library.libraryScanError.mediaServiceUnavailable",
        defaultMessage: "The media service did not respond.",
    }),
    folderNotFound: defineMessage({ id: "library.libraryScanError.folderNotFound", defaultMessage: "The folder does not exist." }),
    folderEmpty: defineMessage({
        id: "library.libraryScanError.folderEmpty",
        defaultMessage: "The folder is empty. Check that the disk is mounted. All titles have been kept.",
    }),
    interrupted: defineMessage({ id: "library.libraryScanError.interrupted", defaultMessage: "Kodiac was restarted during the scan." }),
    unknown: defineMessage({ id: "library.libraryScanError.unknown", defaultMessage: "Unknown error. The log of the API contains details." }),
});

const colors: Record<GQLLibraryScanStatus, ChipProps["color"]> = {
    idle: "success",
    running: "info",
    failed: "error",
};

interface LibraryScanStatusChipProps {
    status: GQLLibraryScanStatus;
    error?: GQLLibraryScanError | null;
}

export function LibraryScanStatusChip({ status, error }: LibraryScanStatusChipProps) {
    const chip = <Chip color={colors[status]} label={<LibraryScanStatus value={status} />} />;
    return error ? <Tooltip title={<LibraryScanError value={error} />}>{chip}</Tooltip> : chip;
}
