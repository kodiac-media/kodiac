export const dynamic = "error";

import { gql } from "@dextinity/site-nextjs";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { libraryFetchOptions } from "@src/library/libraryFetchOptions";
import { validateLibraryPageParams } from "@src/library/libraryPage";
import { TitleDetail } from "@src/title/TitleDetail";
import { titleDetailFragment } from "@src/title/TitleDetail.fragment";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { GQLTitlePageQuery, GQLTitlePageQueryVariables } from "./page.generated";

type Props = PageProps<"/[visibility]/[language]/title/[id]">;

async function fetchTitle(params: Props["params"]) {
    const { language, id } = await params;
    validateLibraryPageParams({ language, id });

    const { titles } = await createGraphQLFetch()<GQLTitlePageQuery, GQLTitlePageQueryVariables>(
        gql`
            query TitlePage($id: ID!, $language: Language!) {
                titles(filter: { id: { equal: $id } }) {
                    nodes {
                        ...TitleDetail
                    }
                }
            }
            ${titleDetailFragment}
        `,
        { id, language: getContentLanguage(language) },
        { method: "GET", ...libraryFetchOptions }, // for request memoization
    );
    return titles.nodes.at(0) ?? notFound();
}

export default async function TitlePage({ params }: Props) {
    return (
        <main id="mainContent">
            <TitleDetail title={await fetchTitle(params)} />
        </main>
    );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { name, overview } = await fetchTitle(params);
    return { title: name, description: overview, robots: { index: false } };
}

export async function generateStaticParams() {
    return [];
}
