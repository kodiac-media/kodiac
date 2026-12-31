import { SvgUse } from "@src/common/helpers/SvgUse";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./PlaybackProgress.module.scss";
import type { PlaybackState } from "./playbackStates";

/** Shows how far the viewer has watched. */
export const PlaybackProgress = ({ state }: { state?: PlaybackState }) => {
    const intl = useIntl();
    if (!state || state.resumePositionMs === 0) {
        return null;
    }
    const share = Math.round((state.resumePositionMs / state.durationMs) * 100);
    return (
        <div
            className={styles.root}
            style={{ "--share": `${share}%` }}
            role="img"
            aria-label={intl.formatMessage({ id: "playbackProgress.share", defaultMessage: "{share} % watched" }, { share })}
        />
    );
};

export const WatchedBadge = ({ state }: { state?: PlaybackState }) =>
    state?.isWatched ? (
        <span className={styles.watched}>
            <SvgUse href="/assets/icons/check.svg#root" width={16} height={16} />
            <FormattedMessage id="playbackProgress.watched" defaultMessage="Watched" />
        </span>
    ) : null;
