import { FormattedMessage } from "react-intl";

import styles from "./LoadingIndicator.module.scss";

export const LoadingIndicator = () => (
    <div className={styles.root} role="status">
        <span className={styles.text}>
            <FormattedMessage id="player.loading" defaultMessage="Loading" />
        </span>
    </div>
);
