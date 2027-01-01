import type { PlaybackState } from "@src/playback/playbackStates";
import { formatTime } from "@src/util/formatTime";
import { FormattedMessage } from "react-intl";

import { PlayActions } from "./PlayActions";

interface MovieActionsProps {
    id: string;
    /** Empty for the normal edition */
    edition?: string;
    state?: PlaybackState;
}

export const MovieActions = ({ id, edition, state }: MovieActionsProps) => (
    <PlayActions
        itemId={id}
        edition={edition}
        state={state}
        showWatched
        label={
            state && state.resumePositionMs > 0 ? (
                <FormattedMessage
                    id="title.resume"
                    defaultMessage="Resume at {position}"
                    values={{ position: formatTime(state.resumePositionMs / 1000) }}
                />
            ) : (
                <FormattedMessage id="title.play" defaultMessage="Play" />
            )
        }
    />
);
