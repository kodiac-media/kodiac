"use client";
import { Button } from "@src/common/components/Button";
import { FormattedMessage } from "react-intl";

import styles from "./SkipLink.module.scss";

export const SkipLink = () => (
    <a className={styles.root} href="#mainContent">
        <Button as="span">
            <FormattedMessage defaultMessage="Skip to main content" id="skipLink.skipToMainContent" />
        </Button>
    </a>
);
