import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./LibraryOverview.module.scss";

/** Leads to the page of a library. */
export const ShowAllLink = ({ id }: { id: string }) => {
    const { locale } = useIntl();
    return (
        <Link className={styles.link} href={createSitePath({ language: locale, path: `/library/${id}` })}>
            <FormattedMessage id="titleRow.showAll" defaultMessage="Show all" />
        </Link>
    );
};
