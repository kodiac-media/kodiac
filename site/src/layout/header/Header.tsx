"use client";
import { Button } from "@src/common/components/Button";
import { MobileMenu } from "@src/layout/header/MobileMenu";
import { PageLayout } from "@src/layout/PageLayout";
import Link from "next/link";
import { FormattedMessage } from "react-intl";

import { DesktopMenu } from "./DesktopMenu";
import type { GQLHeaderFragment } from "./Header.fragment.generated";
import styles from "./Header.module.scss";

interface Props {
    header: GQLHeaderFragment[];
}
export const Header = ({ header }: Props) => {
    return (
        <header>
            <a className={styles.skipLink} href="#mainContent">
                <Button as="span">
                    <FormattedMessage defaultMessage="Skip to main content" id="skipLink.skipToMainContent" />
                </Button>
            </a>
            <PageLayout grid>
                <div className={styles.pageLayoutContent}>
                    <nav className={styles.root}>
                        <Link href="/" className={styles.logo}>
                            <img src="/assets/logo-dark.svg" alt="Kodiac" width={136} height={40} />
                        </Link>
                        <DesktopMenu menu={header} />
                        <MobileMenu menu={header} />
                    </nav>
                </div>
            </PageLayout>
        </header>
    );
};
