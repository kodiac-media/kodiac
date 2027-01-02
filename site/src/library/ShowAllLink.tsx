import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./LibraryOverview.module.scss";

/** Leads from a row to the page with all of its titles. */
export const ShowAllLink = ({ path }: { path: string }) => {
    const { locale } = useIntl();
    return (
        <Link className={styles.link} href={createSitePath({ language: locale, path })}>
            <FormattedMessage id="titleRow.showAll" defaultMessage="Show all" />
        </Link>
    );
};
