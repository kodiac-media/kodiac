"use client";
import type { PosterCardBlockData } from "@src/blocks.generated";
import { usePlaybackStates } from "@src/playback/usePlaybackStates";
import { PosterCard } from "@src/row/PosterCard";
import type { GQLRowPosterFragment } from "@src/row/RowCard.fragment.generated";

import styles from "./TitleGrid.module.scss";

interface TitleGridProps {
    titles: GQLRowPosterFragment[];
    /** What the cards show, otherwise everything */
    card?: PosterCardBlockData;
}

/** The same cards as in a row, one below the other. Needs the width of the page without its margins. */
export const TitleGrid = ({ titles, card }: TitleGridProps) => {
    const states = usePlaybackStates(titles.filter(({ type }) => type === "movie").map(({ id }) => id));
    return (
        <div className={styles.root}>
            <ul className={styles.list}>
                {titles.map((title) => (
                    <PosterCard key={title.id} title={title} state={states.get(title.id)} settings={card} className={styles.item} />
                ))}
            </ul>
        </div>
    );
};
