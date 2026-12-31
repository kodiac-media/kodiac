"use client";
import { PlaybackProgress, WatchedBadge } from "@src/playback/PlaybackProgress";
import type { PlaybackState } from "@src/playback/playbackStates";
import { usePlaybackStates } from "@src/playback/usePlaybackStates";
import Link from "next/link";

import type { GQLTitleCardFragment } from "./TitleCard.fragment.generated";
import styles from "./TitleGrid.module.scss";
import { TitlePoster } from "./TitlePoster";

export const TitleGrid = ({ titles }: { titles: GQLTitleCardFragment[] }) => {
    const states = usePlaybackStates(titles.filter(({ type }) => type === "movie").map(({ id }) => id));

    return (
        <ul className={styles.root}>
            {titles.map((title) => (
                <li key={title.id} className={styles.item}>
                    <TitleCard title={title} state={states.get(title.id)} />
                </li>
            ))}
        </ul>
    );
};

const TitleCard = ({ title: { id, name, year, posterSmall, posterLarge }, state }: { title: GQLTitleCardFragment; state?: PlaybackState }) => {
    return (
        <Link className={styles.card} href={`/title/${id}`}>
            <TitlePoster name={name} posterSmall={posterSmall} posterLarge={posterLarge} sizes="(min-width: 600px) 180px, 45vw" />
            <PlaybackProgress state={state} />
            <span className={styles.name}>{name}</span>
            <span className={styles.details}>
                {year}
                <WatchedBadge state={state} />
            </span>
        </Link>
    );
};
