import { gql } from "@dextinity/site-nextjs";
import { Typography } from "@src/common/components/Typography";
import type { GQLLibraryType, GQLTitleFilter, GQLTitleType } from "@src/graphql.generated";
import { PageLayout } from "@src/layout/PageLayout";
import { discoveryCard } from "@src/row/posterCardSettings";
import { rowPosterFragment } from "@src/row/RowCard.fragment";
import { createGraphQLFetch } from "@src/util/graphQLClient";

import { getContentLanguage } from "./getContentLanguage";
import { libraryFetchOptions } from "./libraryFetchOptions";
import type {
    GQLLibraryOverviewLibrariesQuery,
    GQLLibraryOverviewLibrariesQueryVariables,
    GQLLibraryOverviewTitlesQuery,
    GQLLibraryOverviewTitlesQueryVariables,
} from "./LibraryOverview.generated";
import styles from "./LibraryOverview.module.scss";
import { LibraryTitles } from "./LibraryTitles";
import { ShowLibraryLink } from "./ShowLibraryLink";
import { TitleGrid } from "./TitleGrid";

/** Pages of the default site. The site builder replaces this with blocks. */
const libraryTypeByPath: Record<string, GQLLibraryType> = { "/movies": "movies", "/series": "series", "/anime": "anime" };
const titleTypeByPath: Record<string, GQLTitleType> = { "/movies": "movie", "/series": "series" };
const START_PATH = "/";
const START_PAGE_SIZE = 12;
const LIBRARY_PAGE_SIZE = 60;

/** Shows the latest titles of every library on the start page, and all titles on the page of their type. Titles of mixed libraries are on the pages for movies and series. */
export const LibraryOverview = async ({ path, language }: { path: string; language: string }) => {
    const type = libraryTypeByPath[path];
    const titleType = titleTypeByPath[path];
    const isStartPage = path === START_PATH;
    if (!type && !isStartPage) {
        return null;
    }

    const { libraries } = await createGraphQLFetch()<GQLLibraryOverviewLibrariesQuery, GQLLibraryOverviewLibrariesQueryVariables>(
        gql`
            query LibraryOverviewLibraries {
                libraries {
                    id
                    name
                    type
                }
            }
        `,
        undefined,
        libraryFetchOptions,
    );
    const shownLibraries = libraries.filter((library) => isStartPage || library.type === type || (library.type === "mixed" && titleType));
    const sections = await Promise.all(
        shownLibraries.map(async (library) => ({ library, titles: await fetchTitles(library.id, language, isStartPage, titleType) })),
    );

    return (
        <PageLayout grid>
            <div className={styles.root}>
                {sections
                    .filter(({ titles }) => titles.totalCount > 0)
                    .map(({ library: { id, name }, titles: { nodes, totalCount } }) => (
                        <section key={id} aria-label={name}>
                            {(isStartPage || shownLibraries.length > 1) && (
                                <div className={styles.header}>
                                    <Typography variant="headline550">{name}</Typography>
                                    {isStartPage && <ShowLibraryLink id={id} titleCount={totalCount} />}
                                </div>
                            )}
                            {isStartPage ? (
                                <TitleGrid titles={nodes} card={discoveryCard} />
                            ) : (
                                <LibraryTitles variables={{ filter: getFilter(id, titleType) }} initialTitles={nodes} totalCount={totalCount} />
                            )}
                        </section>
                    ))}
            </div>
        </PageLayout>
    );
};

function getFilter(libraryId: string, type?: GQLTitleType): GQLTitleFilter {
    return { library: { equal: libraryId }, ...(type && { type: { equal: type } }) };
}

async function fetchTitles(libraryId: string, language: string, isStartPage: boolean, type?: GQLTitleType) {
    const { titles } = await createGraphQLFetch()<GQLLibraryOverviewTitlesQuery, GQLLibraryOverviewTitlesQueryVariables>(
        gql`
            query LibraryOverviewTitles($filter: TitleFilter!, $language: Language!, $limit: Int!, $sort: [TitleSort!]!) {
                titles(filter: $filter, language: $language, limit: $limit, sort: $sort) {
                    totalCount
                    nodes {
                        ...RowPoster
                    }
                }
            }
            ${rowPosterFragment}
        `,
        {
            filter: getFilter(libraryId, type),
            language: getContentLanguage(language),
            limit: isStartPage ? START_PAGE_SIZE : LIBRARY_PAGE_SIZE,
            sort: isStartPage ? [{ field: "createdAt", direction: "DESC" }] : [{ field: "sortName", direction: "ASC" }],
        },
        libraryFetchOptions,
    );
    return titles;
}
