import styles from "./RowSkeleton.module.scss";

const CARD_COUNT = 12;

/** Keeps the place of a row while the browser loads it, so that the page does not jump. */
export const RowSkeleton = ({ isLandscape = false }: { isLandscape?: boolean }) => (
    <div className={styles.root} aria-hidden>
        <div className={styles.heading} />
        <div className={styles.track}>
            {Array.from({ length: CARD_COUNT }, (_, index) => (
                <div key={index} className={isLandscape ? styles.landscape : styles.poster} />
            ))}
        </div>
    </div>
);
