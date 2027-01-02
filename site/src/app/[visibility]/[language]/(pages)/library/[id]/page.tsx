export const dynamic = "error";

import { gql } from "@dextinity/site-nextjs";
import { Typography } from "@src/common/components/Typography";
import { PageLayout } from "@src/layout/PageLayout";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { libraryFetchOptions } from "@src/library/libraryFetchOptions";
import styles from "@src/library/LibraryOverview.module.scss";
import { validateLibraryPageParams } from "@src/library/libraryPage";
import { LibraryTitles } from "@src/library/LibraryTitles";
import { titleCardFragment } from "@src/library/TitleCard.fragment";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { GQLLibraryPageQuery, GQLLibraryPageQueryVariables } from "./page.generated";

type Props = PageProps<"/[visibility]/[language]/library/[id]">;

async function fetchLibrary(params: Props["params"]) {
    const { language, id } = await params;
    validateLibraryPageParams({ language, id });

    const { libraries, titles } = await createGraphQLFetch()<GQLLibraryPageQuery, GQLLibraryPageQueryVariables>(
        gql`
            query LibraryPage($id: ID!, $language: Language!) {
                libraries {
                    id
                    name
                }
                titles(filter: { library: { equal: $id } }, limit: 60) {
                    totalCount
                    nodes {
                        ...TitleCard
                    }
                }
            }
            ${titleCardFragment}
        `,
        { id, language: getContentLanguage(language) },
        { method: "GET", ...libraryFetchOptions }, // for request memoization
    );
    const library = libraries.find((candidate) => candidate.id === id);
    return library ? { library, titles } : notFound();
}

export default async function LibraryPage({ params }: Props) {
    const { library, titles } = await fetchLibrary(params);
    return (
        <main id="mainContent">
            <PageLayout grid>
                <div className={styles.root}>
                    <Typography variant="headline600">{library.name}</Typography>
                    <LibraryTitles
                        variables={{ filter: { library: { equal: library.id } } }}
                        initialTitles={titles.nodes}
                        totalCount={titles.totalCount}
                    />
                </div>
            </PageLayout>
        </main>
    );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { library } = await fetchLibrary(params);
    return { title: library.name, robots: { index: false } };
}

export async function generateStaticParams() {
    return [];
}
