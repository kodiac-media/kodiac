import { Typography } from "@src/common/components/Typography";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { PlaybackProgress, WatchedBadge } from "@src/playback/PlaybackProgress";
import type { PlaybackState } from "@src/playback/playbackStates";
import { createSitePath } from "@src/util/createSitePath";
import { formatFileSize } from "@src/util/formatFileSize";
import clsx from "clsx";
import Link from "next/link";
import { FormattedMessage, useIntl } from "react-intl";

import { getEpisodeNumbers } from "./getEpisodeNumbers";
import styles from "./SeasonList.module.scss";
import type { GQLTitleDetailFragment } from "./TitleDetail.fragment.generated";
import { TotalRuntime } from "./TotalRuntime";

interface SeasonListProps {
    seasons: GQLTitleDetailFragment["seasons"];
    states: ReadonlyMap<string, PlaybackState>;
    className?: string;
}

export const SeasonList = ({ seasons, states, className }: SeasonListProps) => {
    const intl = useIntl();
    const { locale } = intl;
    return (
        <div className={clsx(styles.root, className)}>
            {seasons.map(({ id, number, episodeCount, fileSize, episodes }) => (
                <section key={id}>
                    <Typography variant="headline550">
                        {number === 0 ? (
                            <FormattedMessage id="title.specials" defaultMessage="Specials" />
                        ) : (
                            <FormattedMessage id="title.season" defaultMessage="Season {number}" values={{ number }} />
                        )}
                    </Typography>
                    <Typography className={styles.details}>
                        <span>
                            <FormattedMessage
                                id="title.episodeCount"
                                defaultMessage="{count, plural, one {# episode} other {# episodes}}"
                                values={{ count: episodeCount }}
                            />
                        </span>
                        <TotalRuntime episodes={episodes} />
                        {fileSize > 0 && <span>{formatFileSize(intl, fileSize)}</span>}
                    </Typography>
                    <ol className={styles.episodes}>
                        {episodes.map((episode) => {
                            const state = states.get(episode.id);
                            return (
                                <li key={episode.id} className={styles.item}>
                                    <Link
                                        className={styles.episode}
                                        href={createSitePath({ language: locale, path: `/watch/${episode.id}` })}
                                        prefetch={false}
                                    >
                                        <span className={styles.number}>{getEpisodeNumbers(episode.episodesInFile)}</span>
                                        <span className={styles.content}>
                                            <span className={styles.name}>
                                                {episode.episodesInFile
                                                    .map(
                                                        ({ number, name }) =>
                                                            name ??
                                                            intl.formatMessage(
                                                                { id: "title.episode", defaultMessage: "Episode {number}" },
                                                                { number },
                                                            ),
                                                    )
                                                    .join(" / ")}
                                            </span>
                                            <PlaybackProgress state={state} />
                                        </span>
                                        <WatchedBadge state={state} />
                                        {episode.fileRuntimeMinutes && (
                                            <span className={styles.runtime}>
                                                <FormattedMessage
                                                    id="title.runtime"
                                                    defaultMessage="{minutes} min"
                                                    values={{ minutes: episode.fileRuntimeMinutes }}
                                                />
                                            </span>
                                        )}
                                        <SvgUse className={styles.icon} href="/assets/icons/play.svg#root" width={24} height={24} />
                                    </Link>
                                </li>
                            );
                        })}
                    </ol>
                </section>
            ))}
        </div>
    );
};
