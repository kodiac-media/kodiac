import { Button } from "@src/common/components/Button";
import { PlaybackProgress, WatchedBadge } from "@src/playback/PlaybackProgress";
import type { PlaybackState } from "@src/playback/playbackStates";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import type { ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./PlayActions.module.scss";

interface PlayActionsProps {
    itemId: string;
    state?: PlaybackState;
    label: ReactNode;
    showWatched?: boolean;
}

/** Continues at the last position. If there is one, the viewer can also start from the beginning. */
export const PlayActions = ({ itemId, state, label, showWatched = false }: PlayActionsProps) => {
    const { locale } = useIntl();
    const href = createSitePath({ language: locale, path: `/watch/${itemId}` });
    return (
        <div className={styles.root}>
            <div className={styles.buttons}>
                <Button as={Link} href={href}>
                    {label}
                </Button>
                {state && state.resumePositionMs > 0 && (
                    <Button as={Link} href={`${href}?restart=1`} variant="outlined">
                        <FormattedMessage id="title.playFromBeginning" defaultMessage="From the beginning" />
                    </Button>
                )}
                {showWatched && <WatchedBadge state={state} />}
            </div>
            <PlaybackProgress state={state} />
        </div>
    );
};
