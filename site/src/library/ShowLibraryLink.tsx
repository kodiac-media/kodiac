"use client";
import Link from "next/link";
import { FormattedMessage } from "react-intl";

import styles from "./LibraryOverview.module.scss";

export const ShowLibraryLink = ({ id, titleCount }: { id: string; titleCount: number }) => {
    return (
        <Link className={styles.link} href={`/library/${id}`}>
            <FormattedMessage id="library.showAll" defaultMessage="Show all ({count})" values={{ count: titleCount }} />
        </Link>
    );
};
