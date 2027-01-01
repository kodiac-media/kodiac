import { StatusErrorSolid, StatusSuccessSolid, StatusWarningSolid } from "@dextinity/admin-icons";
import { CircularProgress, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { RelativeTime } from "@src/common/RelativeTime";
import type { GQLLibraryScanError, GQLLibraryScanStatus } from "@src/graphql.generated";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { LibraryScanProgress } from "../enums/LibraryScanProgress";
import type { GQLLibraryScanStateFragment } from "../enums/LibraryScanProgress.generated";
import { LibraryProblemCount, LibraryScanError } from "../enums/LibraryScanStatusChip";

const ICON_SIZE = 14;

interface LibraryScanInfoProps {
    status: GQLLibraryScanStatus;
    error: GQLLibraryScanError | null;
    progress: GQLLibraryScanStateFragment["scanProgress"];
    problemCount: number;
    scannedAt: string | null;
}

/** Shows a problem on the left and the last scan on the right, or only the last scan if there is no problem. */
export function LibraryScanInfo({ status, error, progress, problemCount, scannedAt }: LibraryScanInfoProps) {
    if (status === "running") {
        return (
            <Item>
                <CircularProgress size={ICON_SIZE} />
                <SecondaryText>
                    <LibraryScanProgress progress={progress} />
                </SecondaryText>
            </Item>
        );
    }

    const lastScan = (
        <SecondaryText>
            {scannedAt ? (
                <FormattedMessage
                    id="library.scanInfo.scanned"
                    defaultMessage="Scanned {time}"
                    values={{ time: <RelativeTime key="time" value={scannedAt} /> }}
                />
            ) : (
                <FormattedMessage id="library.scanInfo.neverScanned" defaultMessage="Not scanned yet" />
            )}
        </SecondaryText>
    );
    if (status === "failed") {
        return (
            <Root>
                <Item>
                    <StatusErrorSolid color="error" />
                    <Typography variant="body2">
                        {error ? <LibraryScanError value={error} /> : <FormattedMessage id="library.scanInfo.failed" defaultMessage="Scan failed" />}
                    </Typography>
                </Item>
                {lastScan}
            </Root>
        );
    }
    if (problemCount > 0) {
        return (
            <Root>
                <Item>
                    <StatusWarningSolid color="warning" />
                    <Typography variant="body2">
                        <LibraryProblemCount count={problemCount} />
                    </Typography>
                </Item>
                {lastScan}
            </Root>
        );
    }
    return (
        <Item>
            {scannedAt && <StatusSuccessSolid color="success" />}
            {lastScan}
        </Item>
    );
}

const Root = styled("div")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: theme.spacing(4),
}));

const Item = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(2),
    "& > svg, & > .MuiCircularProgress-root": { flexShrink: 0 },
    "& > .MuiSvgIcon-root": { fontSize: ICON_SIZE },
}));

const SecondaryText = styled((props: { children: ReactNode }) => <Typography variant="body2" color="textSecondary" {...props} />)({
    fontWeight: 400,
});
