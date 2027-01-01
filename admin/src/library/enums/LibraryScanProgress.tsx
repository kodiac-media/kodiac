import { gql } from "@apollo/client";
import { FormattedMessage } from "react-intl";

import type { GQLLibraryScanStateFragment } from "./LibraryScanProgress.generated";

export const libraryScanStateFragment = gql`
    fragment LibraryScanState on Library {
        scanStatus
        scanError
        scanRunId
        scanProgress {
            phase
            done
            total
            isStopping
        }
    }
`;

export function LibraryScanProgress({ progress }: { progress: GQLLibraryScanStateFragment["scanProgress"] }) {
    if (progress?.isStopping) {
        return <FormattedMessage id="library.scanProgress.stopping" defaultMessage="Stopping" />;
    }
    if (progress?.phase === "waiting") {
        return <FormattedMessage id="library.scanProgress.waiting" defaultMessage="Waiting for another scan" />;
    }
    if (progress?.phase === "files" && progress.total > 0) {
        return (
            <FormattedMessage
                id="library.scanProgress.files"
                defaultMessage="Files: {done} of {total}"
                values={{ done: progress.done, total: progress.total }}
            />
        );
    }
    if (progress?.phase === "titles" && progress.total > 0) {
        return (
            <FormattedMessage
                id="library.scanProgress.titles"
                defaultMessage="Metadata: {done} of {total}"
                values={{ done: progress.done, total: progress.total }}
            />
        );
    }
    return <FormattedMessage id="library.libraryScanStatus.running" defaultMessage="Scanning" />;
}
