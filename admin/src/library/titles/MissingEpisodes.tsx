import { Chip } from "@mui/material";
import { FormattedMessage } from "react-intl";

interface EpisodeCounts {
    /** Episodes with a file */
    episodeCount: number;
    missingEpisodeCount: number;
}

/** Shown on the poster of a title or season. */
export function MissingEpisodesChip({ count }: { count: number }) {
    return <Chip color="warning" size="small" label={<MissingEpisodeCount count={count} />} />;
}

export function MissingEpisodeCount({ count }: { count: number }) {
    return <FormattedMessage id="library.missingEpisodes.count" defaultMessage="{count} missing" values={{ count }} />;
}

/** For places with the label "Episodes" */
export function EpisodeCount({ episodeCount, missingEpisodeCount }: EpisodeCounts) {
    return missingEpisodeCount > 0 ? (
        <FormattedMessage
            id="library.missingEpisodes.countOfTotal"
            defaultMessage="{count} of {total}"
            values={{ count: episodeCount, total: episodeCount + missingEpisodeCount }}
        />
    ) : (
        episodeCount
    );
}

export function EpisodeCountWithUnit({ episodeCount, missingEpisodeCount }: EpisodeCounts) {
    return missingEpisodeCount > 0 ? (
        <FormattedMessage
            id="library.missingEpisodes.countOfTotalWithUnit"
            defaultMessage="{count} of {total, plural, one {# episode} other {# episodes}}"
            values={{ count: episodeCount, total: episodeCount + missingEpisodeCount }}
        />
    ) : (
        <FormattedMessage
            id="library.seasonList.episodeCount"
            defaultMessage="{count, plural, one {# episode} other {# episodes}}"
            values={{ count: episodeCount }}
        />
    );
}
