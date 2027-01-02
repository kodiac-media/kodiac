import clsx from "clsx";

import styles from "./RowPlaceholder.module.scss";

/** Keeps the place of a row while the browser loads it, so that the page does not jump. It is invisible, so that every row flies in the same way. */
export const RowPlaceholder = ({ isLandscape = false }: { isLandscape?: boolean }) => (
    <div className={styles.root} aria-hidden>
        <div className={clsx(styles.card, isLandscape && styles["card--landscape"])} />
    </div>
);
