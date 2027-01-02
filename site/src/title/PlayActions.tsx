import { Button } from "@src/common/components/Button";
import { PlaybackProgress, WatchedBadge } from "@src/playback/PlaybackProgress";
import type { PlaybackState } from "@src/playback/playbackStates";
import { EDITION_PARAMETER, RESTART_PARAMETER } from "@src/player/playerParameters";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import type { ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./PlayActions.module.scss";

interface PlayActionsProps {
    itemId: string;
    /** Empty for the normal edition of a movie */
    edition?: string;
    state?: PlaybackState;
    label: ReactNode;
    showWatched?: boolean;
    /** More buttons */
    children?: ReactNode;
}

/** Continues at the last position. If there is one, the viewer can also start from the beginning. */
export const PlayActions = ({ itemId, edition, state, label, showWatched = false, children }: PlayActionsProps) => {
    const { locale } = useIntl();
    const getHref = (parameters?: Record<string, string>) => {
        const search = new URLSearchParams({ ...(edition !== undefined && { [EDITION_PARAMETER]: edition }), ...parameters }).toString();
        return createSitePath({ language: locale, path: `/watch/${itemId}` }) + (search && `?${search}`);
    };
    return (
        <div className={styles.root}>
            <div className={styles.buttons}>
                <Button as={Link} href={getHref()}>
                    {label}
                </Button>
                {state && state.resumePositionMs > 0 && (
                    <Button as={Link} href={getHref({ [RESTART_PARAMETER]: "1" })} variant="outlined">
                        <FormattedMessage id="title.playFromBeginning" defaultMessage="From the beginning" />
                    </Button>
                )}
                {children}
                {showWatched && <WatchedBadge state={state} />}
            </div>
            <PlaybackProgress state={state} />
        </div>
    );
};
