export const dynamic = "error";

import { PageLayout } from "@src/layout/PageLayout";
import styles from "@src/library/LibraryOverview.module.scss";
import { getSiteConfig } from "@src/util/siteConfig";
import { WatchlistHeading } from "@src/watchlist/WatchlistHeading";
import { WatchlistTitles } from "@src/watchlist/WatchlistTitles";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { robots: { index: false } };

export default async function WatchlistPage({ params }: PageProps<"/[visibility]/[language]/watchlist">) {
    const { language } = await params;
    if (!getSiteConfig().languages.includes(language)) {
        notFound();
    }
    return (
        <main id="mainContent">
            <PageLayout grid>
                <div className={styles.root}>
                    <WatchlistHeading />
                    <WatchlistTitles />
                </div>
            </PageLayout>
        </main>
    );
}
