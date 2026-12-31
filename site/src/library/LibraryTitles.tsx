"use client";
import { gql } from "@dextinity/site-nextjs";
import type { GQLTitleType } from "@src/graphql.generated";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { useEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";

import { getContentLanguage } from "./getContentLanguage";
import type { GQLMoreTitlesQuery, GQLMoreTitlesQueryVariables } from "./LibraryTitles.generated";
import { titleCardFragment } from "./TitleCard.fragment";
import type { GQLTitleCardFragment } from "./TitleCard.fragment.generated";
import { TitleGrid } from "./TitleGrid";

const PAGE_SIZE = 60;
const graphQLFetch = createGraphQLFetch();

interface LibraryTitlesProps {
    libraryId: string;
    type?: GQLTitleType;
    initialTitles: GQLTitleCardFragment[];
    totalCount: number;
}

/** Shows all titles of a library, or only its movies or series, and loads more of them while scrolling. */
export const LibraryTitles = ({ libraryId, type, initialTitles, totalCount }: LibraryTitlesProps) => {
    const { locale } = useIntl();
    const [moreTitles, setMoreTitles] = useState<GQLTitleCardFragment[]>([]);
    const endRef = useRef<HTMLDivElement>(null);
    const titles = [...initialTitles, ...moreTitles];
    const loadedCount = titles.length;

    useEffect(() => {
        const end = endRef.current;
        if (!end) {
            return;
        }
        let isActive = true;
        const loadMore = async () => {
            const data = await graphQLFetch<GQLMoreTitlesQuery, GQLMoreTitlesQueryVariables>(
                gql`
                    query MoreTitles($filter: TitleFilter!, $language: Language!, $offset: Int!, $limit: Int!) {
                        titles(filter: $filter, language: $language, offset: $offset, limit: $limit) {
                            nodes {
                                ...TitleCard
                            }
                        }
                    }
                    ${titleCardFragment}
                `,
                {
                    filter: { library: { equal: libraryId }, ...(type && { type: { equal: type } }) },
                    language: getContentLanguage(locale),
                    offset: loadedCount,
                    limit: PAGE_SIZE,
                },
            );
            if (isActive) {
                setMoreTitles((current) => [...current, ...data.titles.nodes]);
            }
        };
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    observer.disconnect();
                    loadMore().catch(console.error);
                }
            },
            { rootMargin: "1000px" },
        );
        observer.observe(end);
        return () => {
            isActive = false;
            observer.disconnect();
        };
    }, [libraryId, type, locale, loadedCount]);

    return (
        <>
            <TitleGrid titles={titles} />
            {loadedCount < totalCount && <div ref={endRef} />}
        </>
    );
};
