import type { GQLVideoQuality } from "@src/graphql.generated";
import { fetchEditionPlaybackStates, type PlaybackState } from "@src/playback/playbackStates";
import { type ReactNode, useEffect, useId, useState } from "react";
import { FormattedMessage } from "react-intl";

import styles from "./EditionActions.module.scss";
import { MovieActions } from "./MovieActions";
import type { GQLTitleDetailFragment } from "./TitleDetail.fragment.generated";

interface EditionActionsProps {
    id: string;
    editions: GQLTitleDetailFragment["editions"];
    /** More buttons */
    children?: ReactNode;
}

const qualityNames: Record<GQLVideoQuality, string> = { uhd: "4K", fullHd: "1080p", hd: "720p", sd: "SD" };

/** Lets the viewer choose the edition of a movie. Starts with the last watched one. */
export const EditionActions = ({ id, editions, children }: EditionActionsProps) => {
    const groupName = useId();
    const [states, setStates] = useState<ReadonlyMap<string, PlaybackState>>(new Map());
    const [chosenName, setChosenName] = useState<string>();

    useEffect(() => {
        let isActive = true;
        fetchEditionPlaybackStates(id)
            .then((newStates) => isActive && setStates(newStates))
            .catch(console.error);
        return () => {
            isActive = false;
        };
    }, [id]);

    const lastWatchedName = Array.from(states.keys()).find((name) => editions.some((edition) => edition.name === name));
    const selectedName = chosenName ?? lastWatchedName ?? editions[0].name;

    return (
        <div className={styles.root}>
            <fieldset className={styles.editions}>
                <legend className={styles.legend}>
                    <FormattedMessage id="title.edition" defaultMessage="Edition" />
                </legend>
                {editions.map(({ name, durationMs, quality }) => (
                    <label key={name} className={styles.edition}>
                        <input
                            className={styles.input}
                            type="radio"
                            name={groupName}
                            checked={name === selectedName}
                            onChange={() => setChosenName(name)}
                        />
                        <span className={styles.name}>{name || <FormattedMessage id="title.normalEdition" defaultMessage="Standard version" />}</span>
                        <span className={styles.details}>
                            {durationMs && (
                                <FormattedMessage
                                    id="title.runtime"
                                    defaultMessage="{minutes} min"
                                    values={{ minutes: Math.max(1, Math.round(durationMs / 60_000)) }}
                                />
                            )}
                            {durationMs && quality && " · "}
                            {quality && qualityNames[quality]}
                        </span>
                    </label>
                ))}
            </fieldset>
            <MovieActions id={id} edition={selectedName} state={states.get(selectedName)}>
                {children}
            </MovieActions>
        </div>
    );
};
