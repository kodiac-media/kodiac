import { Button } from "@src/common/components/Button";
import Link from "next/link";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import styles from "./NextEpisode.module.scss";
import type { PlayerState } from "./PlayerController";

/** Length of the credits. Short episodes use a share of their duration instead. */
const MAX_CREDITS_SECONDS = 40;
const CREDITS_SHARE = 0.1;

interface NextEpisodeProps {
    state: PlayerState;
    href: string;
    name: string;
}

export const NextEpisode = ({ state: { position, duration, hasEnded }, href, name }: NextEpisodeProps) => {
    const [isDismissed, setIsDismissed] = useState(false);
    const isInCredits = duration > 0 && duration - position <= Math.min(MAX_CREDITS_SECONDS, duration * CREDITS_SHARE);
    if (!hasEnded && (!isInCredits || isDismissed)) {
        return null;
    }

    return (
        <section className={styles.root}>
            <p className={styles.label}>
                <FormattedMessage id="player.nextEpisode" defaultMessage="Next episode" />
            </p>
            <p className={styles.name}>{name}</p>
            <div className={styles.actions}>
                <Button as={Link} href={href} replace>
                    <FormattedMessage id="player.playNextEpisode" defaultMessage="Play" />
                </Button>
                {!hasEnded && (
                    <Button variant="text" onClick={() => setIsDismissed(true)}>
                        <FormattedMessage id="player.dismissNextEpisode" defaultMessage="Hide" />
                    </Button>
                )}
            </div>
        </section>
    );
};
