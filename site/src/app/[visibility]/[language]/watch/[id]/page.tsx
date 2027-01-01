export const dynamic = "error";

import { gql } from "@dextinity/site-nextjs";
import { getContentLanguage } from "@src/library/getContentLanguage";
import { libraryFetchOptions } from "@src/library/libraryFetchOptions";
import { validateLibraryPageParams } from "@src/library/libraryPage";
import { PlayerLoader } from "@src/player/PlayerLoader";
import { getEpisodeNumbers } from "@src/title/getEpisodeNumbers";
import { createSitePath } from "@src/util/createSitePath";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { GQLWatchPageQuery, GQLWatchPageQueryVariables } from "./page.generated";

type Props = PageProps<"/[visibility]/[language]/watch/[id]">;
type Item = NonNullable<GQLWatchPageQuery["playableItem"]>;

async function fetchItem(params: Props["params"]): Promise<Item> {
    const { language, id } = await params;
    validateLibraryPageParams({ language, id });

    const { playableItem } = await createGraphQLFetch()<GQLWatchPageQuery, GQLWatchPageQueryVariables>(
        gql`
            query WatchPage($id: ID!, $language: Language!) {
                playableItem(id: $id) {
                    title {
                        id
                        name(language: $language)
                    }
                    episode {
                        ...WatchPageEpisode
                    }
                    nextEpisode {
                        ...WatchPageEpisode
                    }
                }
            }

            fragment WatchPageEpisode on Episode {
                id
                episodesInFile {
                    number
                    name(language: $language)
                }
                season {
                    number
                }
            }
        `,
        { id, language: getContentLanguage(language) },
        { method: "GET", ...libraryFetchOptions }, // for request memoization
    );
    return playableItem ?? notFound();
}

export default async function WatchPage({ params }: Props) {
    const { language, id } = await params;
    const { title, episode, nextEpisode } = await fetchItem(params);

    return (
        <main>
            {/* The key creates a new player for the next episode */}
            <PlayerLoader
                key={id}
                itemId={id}
                title={title.name}
                subtitle={episode ? getEpisodeName(episode) : undefined}
                backHref={createSitePath({ language, path: `/title/${title.id}` })}
                nextEpisode={
                    nextEpisode
                        ? { href: createSitePath({ language, path: `/watch/${nextEpisode.id}` }), name: getEpisodeName(nextEpisode) }
                        : undefined
                }
            />
        </main>
    );
}

/** Short form that is common in German and English, for example `S1 E2 · Pilot` */
function getEpisodeName({ episodesInFile, season }: NonNullable<Item["episode"]>): string {
    const names = episodesInFile.flatMap(({ name }) => name ?? []).join(" / ");
    return [`S${season.number} E${getEpisodeNumbers(episodesInFile)}`, names].filter(Boolean).join(" · ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { title } = await fetchItem(params);
    return { title: title.name, robots: { index: false } };
}

export async function generateStaticParams() {
    return [];
}
