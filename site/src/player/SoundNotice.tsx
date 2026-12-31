import { useEffect, useState } from "react";
import { FormattedMessage } from "react-intl";

import styles from "./SoundNotice.module.scss";

const VISIBLE_MS = 8000;

/** Explains why nothing can be heard. */
export const SoundNotice = () => {
    const [isVisible, setIsVisible] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => setIsVisible(false), VISIBLE_MS);
        return () => clearTimeout(timer);
    }, []);

    return (
        isVisible && (
            <p className={styles.root} role="status">
                <FormattedMessage id="player.noSound" defaultMessage="This video has no sound." />
            </p>
        )
    );
};
