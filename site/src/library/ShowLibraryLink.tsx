"use client";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./LibraryOverview.module.scss";

export const ShowLibraryLink = ({ id, titleCount }: { id: string; titleCount: number }) => {
    const { locale } = useIntl();
    return (
        <Link className={styles.link} href={createSitePath({ language: locale, path: `/library/${id}` })}>
            <FormattedMessage id="library.showAll" defaultMessage="Show all ({count})" values={{ count: titleCount }} />
        </Link>
    );
};
