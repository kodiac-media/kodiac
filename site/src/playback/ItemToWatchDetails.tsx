import { FormattedMessage } from "react-intl";

import type { GQLItemToWatchFragment } from "./itemsToWatch.generated";

/** Names the episode of a series and the time that is left. */
export const ItemToWatchDetails = ({ item: { episode, state } }: { item: GQLItemToWatchFragment }) => {
    const remainingMinutes = state && state.resumePositionMs > 0 ? Math.ceil((state.durationMs - state.resumePositionMs) / 60_000) : undefined;
    return (
        <>
            {episode && (
                <span>
                    <FormattedMessage
                        id="itemToWatch.episode"
                        defaultMessage="Season {season}, episode {episode}"
                        values={{ season: episode.season.number, episode: episode.number }}
                    />
                </span>
            )}
            {remainingMinutes !== undefined && (
                <span>
                    <FormattedMessage id="itemToWatch.remaining" defaultMessage="{minutes} min left" values={{ minutes: remainingMinutes }} />
                </span>
            )}
        </>
    );
};
