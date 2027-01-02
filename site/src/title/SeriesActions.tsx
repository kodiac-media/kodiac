import { gql } from "@dextinity/site-nextjs";
import type { PlaybackState } from "@src/playback/playbackStates";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { type ReactNode, useEffect, useState } from "react";
import { FormattedMessage } from "react-intl";

import { getEpisodeNumbers } from "./getEpisodeNumbers";
import { PlayActions } from "./PlayActions";
import type { GQLEpisodeToWatchQuery, GQLEpisodeToWatchQueryVariables } from "./SeriesActions.generated";
import type { GQLTitleDetailFragment } from "./TitleDetail.fragment.generated";

const graphQLFetch = createGraphQLFetch();

interface SeriesActionsProps {
    title: GQLTitleDetailFragment;
    states: ReadonlyMap<string, PlaybackState>;
    /** More buttons */
    children?: ReactNode;
}

export const SeriesActions = ({ title: { id, seasons }, states, children }: SeriesActionsProps) => {
    const [episodeId, setEpisodeId] = useState<string>();

    useEffect(() => {
        let isActive = true;
        graphQLFetch<GQLEpisodeToWatchQuery, GQLEpisodeToWatchQueryVariables>(
            gql`
                query EpisodeToWatch($titleId: ID!) {
                    episodeToWatch(titleId: $titleId) {
                        id
                    }
                }
            `,
            { titleId: id },
        )
            .then(({ episodeToWatch }) => isActive && setEpisodeId(episodeToWatch?.id))
            .catch(console.error);
        return () => {
            isActive = false;
        };
        // The progress decides which episode follows
    }, [id, states]);

    // Until the progress is loaded, it is the first episode. Specials have the number 0.
    const season =
        seasons.find(({ episodes }) => episodes.some((episode) => episode.id === episodeId)) ??
        seasons.find(({ number }) => number > 0) ??
        seasons.at(0);
    const episode = season?.episodes.find((candidate) => candidate.id === episodeId) ?? season?.episodes.at(0);
    if (!season || !episode) {
        return children;
    }

    const state = states.get(episode.id);
    const values = { season: season.number, episode: getEpisodeNumbers(episode.episodesInFile) };
    return (
        <PlayActions
            itemId={episode.id}
            state={state}
            label={
                state && state.resumePositionMs > 0 ? (
                    <FormattedMessage id="title.resumeEpisode" defaultMessage="Resume season {season}, episode {episode}" values={values} />
                ) : (
                    <FormattedMessage id="title.playEpisode" defaultMessage="Play season {season}, episode {episode}" values={values} />
                )
            }
        >
            {children}
        </PlayActions>
    );
};
