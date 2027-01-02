import { ItemToWatchDetails } from "@src/playback/ItemToWatchDetails";
import { PlaybackProgress } from "@src/playback/PlaybackProgress";
import { FormattedMessage } from "react-intl";

import styles from "./ContinueWatchingPreview.module.scss";
import type { fetchContinueWatching } from "./personalRows";

const MINUTE_MS = 60_000;

/** Names what continues and how far the viewer has watched. */
export const ContinueWatchingPreview = ({ item }: { item: Awaited<ReturnType<typeof fetchContinueWatching>>[number] }) => {
    const { title, episode, state } = item;
    return (
        <>
            <span className={styles.name}>
                {!episode ? (
                    title.name
                ) : episode.name ? (
                    <FormattedMessage
                        id="continueWatchingPreview.episode"
                        defaultMessage="Season {season}, episode {episode}: {name}"
                        values={{ season: episode.season.number, episode: episode.number, name: episode.name }}
                    />
                ) : (
                    <ItemToWatchDetails item={{ ...item, state: null }} />
                )}
            </span>
            {state && state.resumePositionMs > 0 && (
                <div className={styles.progress}>
                    <PlaybackProgress state={state} />
                    <span className={styles.position}>
                        <FormattedMessage
                            id="continueWatchingPreview.position"
                            defaultMessage="{position} of {duration} min"
                            values={{
                                position: Math.floor(state.resumePositionMs / MINUTE_MS),
                                duration: Math.ceil(state.durationMs / MINUTE_MS),
                            }}
                        />
                    </span>
                </div>
            )}
        </>
    );
};
